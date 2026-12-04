// Rename, copy, move and swap patches. The only write the app knows is the pedal's "save the edit buffer into a slot as this name", so each
// step puts the source patch in the edit buffer, saves it, leaves the slot and reads it back. Every slot is copied to the backups before
// it is written, and copy and move only write over empty slots. EXPERIMENTAL: not yet run on a real pedal.
import type { AmperoSession } from "./lib/session.mjs";
import type { Patch } from "./lib/protocol.mjs";

export type PatchOp = { kind: "rename"; slot: number; name: string } | { kind: "copy" | "move"; from: number; to: number } | { kind: "swap"; a: number; b: number };

export const EMPTY_NAME = "Empty";
export const NAME_MAX = 16;
/** How long the pedal gets after a patch is selected before it is read */
const SETTLE_MS = 400;

export const isEmptyName = (name: string | undefined) => name?.trim() === EMPTY_NAME;

/** Why this name cannot be given to a patch, or null when it can. */
export function nameProblem(name: string): string | null {
  const n = name.trim();
  if (!n) return "Type a name.";
  if (n.length > NAME_MAX) return `A name has at most ${NAME_MAX} characters.`;
  if (!/^[\x20-\x7e]+$/.test(n)) return "Use letters without accents, numbers and common signs.";
  if (n === EMPTY_NAME) return `"${EMPTY_NAME}" marks a free slot.`;
  return null;
}

/** Everything of a patch that moves with it, apart from its name. */
const body = (p: Patch) => JSON.stringify([p.style, p.order, p.modules, p.codes, p.params, p.onoff, p.sceneNames]);

interface Step {
  from: number;
  to: number;
  name: string;
  label: string;
}

/** The saves an operation takes, in order. Throws, before anything is written, when it cannot be done. */
export function planOp(op: PatchOp, names: readonly string[]): Step[] {
  const used = (i: number) => names[i] !== undefined && !isEmptyName(names[i]);
  const free = (i: number) => isEmptyName(names[i]);
  const nameAt = (i: number) => names[i].trim();
  const at = (i: number) => String(i + 1).padStart(3, "0");
  const spare = (...taken: number[]) => {
    const i = names.findIndex((n, k) => isEmptyName(n) && !taken.includes(k));
    if (i < 0) throw new Error("This needs more empty slots on the pedal than there are.");
    return i;
  };
  if (op.kind === "rename") {
    if (!used(op.slot)) throw new Error("There is no patch in that slot.");
    const problem = nameProblem(op.name);
    if (problem) throw new Error(problem);
    return [{ from: op.slot, to: op.slot, name: op.name.trim(), label: `Renaming ${at(op.slot)}` }];
  }
  if (op.kind === "swap") {
    const { a, b } = op;
    if (a === b || !used(a) || !used(b)) throw new Error("Pick two different patches to swap.");
    const temp = spare();
    const blank = spare(temp);
    return [
      { from: a, to: temp, name: nameAt(a), label: `Keeping ${nameAt(a)} in ${at(temp)}` },
      { from: b, to: a, name: nameAt(b), label: `Putting ${nameAt(b)} in ${at(a)}` },
      { from: temp, to: b, name: nameAt(a), label: `Putting ${nameAt(a)} in ${at(b)}` },
      { from: blank, to: temp, name: EMPTY_NAME, label: `Freeing ${at(temp)}` },
    ];
  }
  const { from, to } = op;
  if (!used(from)) throw new Error("There is no patch in that slot.");
  if (!free(to)) throw new Error("Copy and move only go to an empty slot.");
  const copy = { from, to, name: nameAt(from), label: `Copying ${nameAt(from)} to ${at(to)}` };
  if (op.kind === "copy") return [copy];
  return [copy, { from: spare(to), to: from, name: EMPTY_NAME, label: `Freeing ${at(from)}` }];
}

export interface OrganizeHooks {
  /** Keep a copy of a slot before it is written. Throwing stops the operation with that slot untouched. */
  backup(slot: number, patch: Patch): void;
  /** What is being done now */
  progress(text: string): void;
  /** A slot as it was read back after being written */
  written(slot: number, patch: Patch): void;
}

export async function runOp(session: AmperoSession, op: PatchOp, names: readonly string[], hooks: OrganizeHooks, settle = SETTLE_MS): Promise<void> {
  const steps = planOp(op, names);
  /** Select a slot and read it: its stored patch is then in the edit buffer. */
  const open = async (slot: number) => {
    await session.select(slot);
    await new Promise((r) => setTimeout(r, settle));
    return session.patch(slot);
  };
  const done: string[] = [];
  try {
    for (const step of steps) {
      hooks.progress(`${step.label}…`);
      const before = await open(step.to);
      hooks.backup(step.to, before);
      const source = step.from === step.to ? before : await open(step.from);
      await session.save(step.to, step.name);
      // Leave the slot before reading it back: the pedal answers for the patch it is on with the edit buffer, not with what it stored.
      await open(step.from === step.to ? (step.to === 0 ? 1 : step.to - 1) : step.from);
      const stored = await open(step.to);
      if (stored.name.trim() !== step.name || body(stored) !== body(source)) throw new Error(`The pedal did not store slot ${step.to + 1} as expected.`);
      hooks.written(step.to, stored);
      done.push(step.label);
    }
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    throw new Error(`${why}${done.length ? ` Done before that: ${done.join("; ")}.` : ""} Copies of the slots as they were are in Device › Backups.`);
  }
}
