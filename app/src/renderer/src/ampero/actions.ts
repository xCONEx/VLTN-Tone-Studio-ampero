// Footswitch actions: a press of a MIDI controller (or of the pedal, when it sends one) moves knobs by a step, a percentage or to a value,
// within each knob's limits, and can bring them back. This file is the logic only; the store applies it and the Rig screen edits the rules.

export type Gesture = "single" | "double" | "long" | "hold" | "release";
export type Op = "add" | "sub" | "percent" | "set" | "restore";

export const GESTURES: { id: Gesture; label: string }[] = [
  { id: "single", label: "Single press" },
  { id: "double", label: "Double press" },
  { id: "long", label: "Long press (on release)" },
  { id: "hold", label: "Hold (while pressed)" },
  { id: "release", label: "Release after a hold" },
];

export const OPS: { id: Op; label: string }[] = [
  { id: "add", label: "Add" },
  { id: "sub", label: "Subtract" },
  { id: "percent", label: "Change by %" },
  { id: "set", label: "Set to" },
  { id: "restore", label: "Back to the original" },
];

export interface Step {
  /** Screen position of the block (0..11) */
  position: number;
  paramId: number;
  op: Op;
  amount: number;
}

export interface Rule {
  id: string;
  /** The controller's Control Change number */
  cc: number;
  gesture: Gesture;
  /** Scenes (0-based) the rule works in; empty means all */
  scenes: number[];
  steps: Step[];
}

/** The value after a step. Always inside min..max: a knob at its limit stays there. `original` is the value before any step. */
export function nextValue(op: Op, current: number, amount: number, min: number, max: number, original: number): number {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  switch (op) {
    case "add":
      return clamp(current + amount);
    case "sub":
      return clamp(current - amount);
    case "percent":
      return clamp(current * (1 + amount / 100));
    case "set":
      return clamp(amount);
    case "restore":
      return clamp(original);
  }
}

export const ruleApplies = (rule: Rule, cc: number, gesture: Gesture, scene: number) => rule.cc === cc && rule.gesture === gesture && (rule.scenes.length === 0 || rule.scenes.includes(scene));

export interface Timers {
  set(fn: () => void, ms: number): unknown;
  clear(id: unknown): void;
}

const real: Timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>) };

interface Switch {
  down: boolean;
  held: boolean;
  holdTimer: unknown;
  singleTimer: unknown;
  waitingSecond: boolean;
}

/**
 * Turns presses (a Control Change of 64 or more) and releases into gestures, per controller number. A single press waits `doubleMs` for a
 * second one only when `usesDouble(cc)` says a rule needs it; otherwise it is reported at once.
 */
export class GestureDetector {
  private readonly sw = new Map<number, Switch>();

  constructor(
    private readonly emit: (cc: number, gesture: Gesture) => void,
    private readonly usesDouble: (cc: number) => boolean,
    private readonly opts = { holdMs: 500, doubleMs: 300 },
    private readonly timers: Timers = real,
  ) {}

  input(cc: number, value: number) {
    let s = this.sw.get(cc);
    if (!s) this.sw.set(cc, (s = { down: false, held: false, holdTimer: null, singleTimer: null, waitingSecond: false }));
    const press = value >= 64;
    if (press === s.down) return;
    s.down = press;
    if (press) {
      if (s.waitingSecond) {
        this.timers.clear(s.singleTimer);
        s.waitingSecond = false;
        s.held = true; // the release of the second press says nothing more
        this.emit(cc, "double");
        return;
      }
      s.held = false;
      s.holdTimer = this.timers.set(() => {
        s.held = true;
        this.emit(cc, "hold");
      }, this.opts.holdMs);
      return;
    }
    this.timers.clear(s.holdTimer);
    if (s.held) {
      const wasHold = s.holdTimer !== null;
      s.holdTimer = null;
      if (wasHold) {
        this.emit(cc, "long");
        this.emit(cc, "release");
      }
      s.held = false;
      return;
    }
    s.holdTimer = null;
    if (!this.usesDouble(cc)) {
      this.emit(cc, "single");
      return;
    }
    s.waitingSecond = true;
    s.singleTimer = this.timers.set(() => {
      s.waitingSecond = false;
      this.emit(cc, "single");
    }, this.opts.doubleMs);
  }

  dispose() {
    for (const s of this.sw.values()) {
      this.timers.clear(s.holdTimer);
      this.timers.clear(s.singleTimer);
    }
    this.sw.clear();
  }
}
