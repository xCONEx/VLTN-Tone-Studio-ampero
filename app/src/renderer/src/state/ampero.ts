// The Hotone Ampero II connection, kept outside the screens so the title bar, the status bar, the Rig, the Library and Device all
// show the same pedal. Live edits (knobs, switches, scenes) change the pedal's edit buffer; only an explicit Save writes a slot, and
// a patch change with unsaved edits asks first. What the pedal does by itself (a knob turned on it) is read back every second or two,
// because reading the current patch returns its edit buffer (checked on a real Stomp II).
import { planTone, type Recipe } from "@/ampero/tones";
import { create } from "zustand";
import { AmperoError, AmperoSession } from "@/ampero/lib/session.mjs";
import { parsePatch } from "@/ampero/lib/protocol.mjs";
import { deviceOfScenes, readControls } from "@/ampero/lib/stage.mjs";
import { positionName } from "@/ampero/lib/patch.mjs";
import { GestureDetector, PEDAL_KEY, nextValue, pressedFootswitches, ruleApplies, triggerKey, type Gesture, type Rule } from "@/ampero/actions";
import type { Patch } from "@/ampero/lib/protocol.mjs";
import { allModels, modelByCode } from "@/ampero/catalog";
import { useAliases } from "@/ampero/names";
import { groupOf } from "@/ampero/lib/globals.mjs";
import { refsOf, relink } from "@/ampero/pack";
import { presetOfDump } from "@/ampero/lib/files.mjs";
import { sendUpload, writePresetInto, type Upload } from "@/ampero/transfer";
import { planOp, runOp, type PatchOp } from "@/ampero/organize";
import { addBackup, downloadBackupZip, listBackups, type PatchBackup } from "@/ampero/backups";

export type AmperoStatus = "idle" | "connecting" | "reading" | "ready" | "error";

/** What the Library needs of a stored patch: its chain, as the pedal keeps it. */
export interface PatchSummary {
  name: string;
  order: number[];
  modules: number[];
  codes: number[];
  on: number[];
}

const CACHE_KEY = "ampero.summaries.v1";
/**
 * How often the pedal is asked. The slot costs about 20 ms of the pedal's time and the whole patch about 170 ms. Asking every 150 / 400 ms
 * kept the pedal busy half of the time, and a Stomp II stopped answering MIDI after sessions like that (it needed a restart), so the load is
 * kept near a sixth: the slot every 400 ms, the patch (and scene) every 1.5 s. A scene change on the pedal still arrives at once, because the
 * pedal announces it. Nothing is asked while the window is hidden.
 */
const TICK_MS = 400;
const PATCH_EVERY_MS = 1500;
const RETRY_MS = 4000;
/** How long after the last patch selection the pedal is left alone before the patch is read. Quick stepping reads only the last one. */
const SETTLE_MS = 200;
/** After one of our own writes the pedal's echo is not a change made on the pedal. */
const OWN_WRITE_QUIET_MS = 1500;

function loadCache(): Record<number, PatchSummary> {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}") as Record<number, PatchSummary>;
  } catch {
    return {};
  }
}

const summaryOf = (p: Patch): PatchSummary => ({ name: p.name, order: p.order, modules: p.modules, codes: p.codes, on: p.onoff[0] });

/** Two patches are the same when their chain, switches and knobs are. */
export const fingerprint = (p: Patch) => JSON.stringify([p.name, p.order, p.modules, p.codes, p.params, p.onoff, p.volumes]);

/** True while the Ampero is the pedal in use: the Rig and the Library then show it. */
export const amperoInUse = (status: AmperoStatus) => status === "connecting" || status === "reading" || status === "ready";

/** A patch that uses a loaded file, with the preset as it was read */
export interface RefHit {
  slot: number;
  name: string;
  preset: Uint8Array;
}

export type PendingChoice = "save" | "discard" | "cancel";

export interface AmperoState {
  status: AmperoStatus;
  error: string | null;
  port: string;
  firmware: string;
  names: string[];
  current: number | null;
  patch: Patch | null;
  scene: number;
  /** The pedal is in Scene 4 or 5, which a patch does not have: nothing may be edited there */
  sceneLocked: boolean;
  /** The edit buffer differs from the stored patch, whether the change was made here or on the pedal */
  edited: boolean;
  /** Stored patches read so far, by slot, for the Library */
  summaries: Record<number, PatchSummary>;
  summaryDone: number;
  /** A patch change waits for the answer to "save the changes?" */
  pendingSwitch: number | null;
  saving: boolean;
  /** The selected patch has not been read yet: the screen shows a copy read earlier (or the one before), and edits wait */
  loading: boolean;
  /** A model change is on its way to the pedal: the board already shows it, knobs wait */
  swapping: boolean;
  /** What a rename, copy, move or swap is doing now, or null */
  organizing: string | null;
  /** How the last one ended */
  notice: { ok: boolean; text: string } | null;
  /** Rename, copy, move or swap patches on the pedal (experimental). Refused with unsaved edits. */
  organize(op: PatchOp): Promise<void>;
  /** The pedal's global settings by group, once read */
  globals: Record<number, Uint8Array> | null;
  /** A settings read or change is on its way */
  globalsBusy: boolean;
  globalsError: string | null;
  loadGlobals(): Promise<void>;
  setGlobal(addr: number, value: number): Promise<void>;
  /** Write a preset (see ampero/lib/files) into a slot, keeping a copy of what was there (experimental) */
  importPreset(slot: number, preset: Uint8Array): Promise<boolean>;
  /** The stored patch of a slot as a dump, for export. The pedal steps to it and back. */
  readSlot(slot: number): Promise<Uint8Array | null>;
  /** Send an IR or NAM model to a free slot of the pedal (experimental) */
  upload(file: Upload, slot: number, name: string): Promise<boolean>;
  /** Send a pack's files to free slots, then write its presets into empty slots (experimental) */
  installPack(presets: { slot: number; preset: Uint8Array }[], uploads: { upload: Upload; slot: number; name: string }[]): Promise<boolean>;
  eq: { on: boolean; values: number[] } | null;
  loadEq(): Promise<void>;
  /** One value of the global EQ (index -1: its main switch), read back */
  setEq(index: number, value: number): Promise<void>;
  /** Every patch that uses a User IR, NAM model or Sound Clone. The pedal steps through them all and comes back. */
  findRef(code: number): Promise<RefHit[] | null>;
  /** Point those patches at another slot, sending `file` there first if given (experimental) */
  replaceRef(from: number, to: number, hits: RefHit[], file: Upload | null): Promise<boolean>;
  /** Stop a Library scan or a backup of every patch after the patch being read */
  cancelScan(): void;
  /** Copies of patches kept before they were overwritten, newest first */
  backups: PatchBackup[];
  /** Progress of a backup of every patch: slots done of slots to read, or null */
  backupProgress: { done: number; total: number } | null;
  /** Read every patch and save them to one file. The pedal steps through them and comes back (refused with unsaved edits). */
  backupAll(): Promise<void>;
  refreshBackups(): void;
  /** Fill the Library chains from patch bytes (an exported backup), without asking the pedal */
  importSummaries(items: { slot: number; name: string; raw: Uint8Array }[]): void;
  /** The Library is reading every patch: the pedal steps through them */
  scanning: boolean;
  /** Read the patches the Library does not have yet (refused with unsaved edits) */
  scanAll(): Promise<void>;
  /** Another model for the block at `position` (live) */
  setModel(position: number, code: number): Promise<void>;
  connect(silent?: boolean): Promise<boolean>;
  /** Connect at launch and keep looking for the pedal when it is unplugged. Resolves with whether the first try found it. */
  autoConnect(): Promise<boolean>;
  stopAuto(): void;
  select(idx: number): Promise<void>;
  step(delta: number): Promise<void>;
  answerPending(choice: PendingChoice): Promise<void>;
  save(): Promise<void>;
  /** Drop the live edits: select the stored patch again */
  discard(): Promise<void>;
  setScene(scene: number): void;
  /** Knob, volume and block edits since the patch was read, newest last: undone and redone one at a time */
  /** Footswitch actions by patch slot (see ampero/actions.ts), and the last MIDI message seen on the pedal's port */
  actionRules: Record<number, Rule[]>;
  actionsOn: boolean;
  lastMidi: string | null;
  /** True while the next controller press is wanted for a rule; the number it was is `learnedCc` */
  learning: boolean;
  learnedCc: number | null;
  setActionRules(slot: number, rules: Rule[]): void;
  setActionsOn(on: boolean): void;
  /** Listen to the pedal's own footswitches (sends the editor's greeting so the pedal announces them) */
  pedalTriggers: boolean;
  /** What the pedal last announced about its footswitches, in words, and whether the greeting was sent: to see why a press did or did not count */
  lastPedal: string | null;
  pedalGreeted: boolean;
  setPedalTriggers(on: boolean): void;
  startLearn(): void;
  stopLearn(): void;
  canUndo: boolean;
  canRedo: boolean;
  undo(): Promise<void>;
  redo(): Promise<void>;
  setBlock(position: number, on: boolean): void;
  /** Build a recipe of the tone creator into an empty slot, with its three scenes, and go to it */
  createTone(recipe: Recipe, slot: number): Promise<boolean>;
  /** Another order for the chain (slot id by screen position), live on the pedal */
  setOrder(order: number[]): void;
  setParam(sid: number, paramId: number, value: number): void;
  /** Patch volume of the scene being played (live) */
  setVolume(volume: number): void;
  /** The pedal's own tuner was opened from here */
  pedalTuner: boolean;
  setPedalTuner(on: boolean): void;
}

let session: AmperoSession | null = null;
let readRun = 0;
let baseline = "";
/** The patch as the pedal had it stored when it was last read clean: what a Save is about to overwrite */
let baselineRaw: Uint8Array | null = null;
let baselineName = "";
let lastOwnWrite = 0;
let polling = false;
let lastPatchRead = 0;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let retryTimer: ReturnType<typeof setInterval> | null = null;
const pending = new Map<string, [number, number, number]>();
let flushing = false;
/** Resolves when every knob value waiting to be sent has gone out */
let flushDone: Promise<void> = Promise.resolve();
/** Goes up with every patch change; a read made for an earlier one is dropped */
let intent = 0;
let loadTimer: ReturnType<typeof setTimeout> | null = null;
let baselineSlot: number | null = null;
/** Patches read in this connection, so a patch seen before is on screen the moment it is chosen */
const seen = new Map<number, Patch>();
/** Models chosen and not yet sent, by slot: clicking through models sends only the latest */
const models = new Map<number, [module: number, code: number]>();
/** How to open a session: the real pedal, or the simulated one of `?mock=ampero` */
let open = () => AmperoSession.connect();

/** Use another source of sessions (the simulator). Call before connecting. */
export function setAmperoSource(source: () => Promise<AmperoSession>) {
  open = source;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

const messageOf = (e: unknown) => (e instanceof AmperoError || e instanceof Error ? e.message : String(e));

/** A Stomp patch has three scenes; the screens show the third while the pedal is in a fourth or fifth, with editing off. A Stage has five. */
const sceneState = (scene: number, count = 3) => ({ scene: Math.min(scene, count - 1), sceneLocked: scene > count - 1 });

const RULES_KEY = "ampero-actions-v1";
const PEDAL_TRIGGERS_KEY = "ampero-pedal-triggers";
function loadRules(): Record<number, Rule[]> {
  try {
    const v = JSON.parse(localStorage.getItem(RULES_KEY) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

export const useAmpero = create<AmperoState>((set, get) => {
  const fail = (e: unknown) => set({ status: "error", error: messageOf(e), loading: false, swapping: false });
  /** A failure of a session that has since been closed or replaced says nothing about the pedal now in use */
  const failFor = (s: AmperoSession) => (e: unknown) => {
    if (session === s) fail(e);
  };

  /** Undo history of knob, volume and block edits. A change of the same control within a second is one step (a drag). */
  type Edit = { key: string; scene: number; kind: "param" | "volume" | "block"; sid: number; paramId: number; from: number; to: number; at: number };
  let history: Edit[] = [];
  let future: Edit[] = [];
  const syncHistory = () => set({ canUndo: history.length > 0, canRedo: future.length > 0 });
  const clearHistory = () => {
    history = [];
    future = [];
    syncHistory();
  };
  const record = (e: Omit<Edit, "at">) => {
    if (e.from === e.to) return;
    const now = Date.now();
    const last = history[history.length - 1];
    if (last && last.key === e.key && last.scene === e.scene && now - last.at < 1000) {
      last.to = e.to;
      last.at = now;
      if (last.from === last.to) history.pop();
    } else {
      history.push({ ...e, at: now });
      if (history.length > 100) history.shift();
    }
    future = [];
    syncHistory();
  };

  /** The patch as the pedal stores it, as far as it is known. `keep` holds the stored copy known before a lost connection. */
  const adopt = (idx: number, patch: Patch, scene: number, keep = false) => {
    if (!keep) {
      baseline = fingerprint(patch);
      baselineRaw = patch.raw ?? null;
      baselineName = patch.name;
      baselineSlot = idx;
      clearHistory();
      originals.clear();
    }
    seen.set(idx, patch);
    lastPatchRead = Date.now();
    set({ patch, ...sceneState(scene, patch.scenes), edited: fingerprint(patch) !== baseline, loading: false });
  };

  /** Read the patch the pedal is on and make it the one shown. Dropped when another patch is selected meanwhile. */
  const load = async (s: AmperoSession, idx: number, { keep = false } = {}) => {
    const mine = intent;
    const wanted = () => mine === intent && session === s;
    set({ current: idx });
    try {
      const patch = await s.patch(idx, true, wanted);
      const scene = await s.sceneIndex(true);
      if (!wanted()) return;
      adopt(idx, patch, scene, keep);
      set((st) => ({ summaries: { ...st.summaries, [idx]: summaryOf(patch) } }));
    } catch (e) {
      if (wanted()) throw e;
    }
  };

  /** The screen follows a patch change at once; the pedal is read after it settles. */
  const switchTo = (idx: number) => {
    const { current, edited } = get();
    // Edits left behind are lost on the pedal, so the copy that has them is not shown again
    if (edited && current !== null) seen.delete(current);
    intent++;
    if (loadTimer) clearTimeout(loadTimer);
    loadTimer = null;
    pending.clear();
    models.clear();
    const known = seen.get(idx);
    set({ current: idx, loading: true, swapping: false, edited: false, ...(known ? { patch: known } : {}) });
  };

  const loadSoon = (s: AmperoSession, idx: number) => {
    const mine = intent;
    loadTimer = setTimeout(() => {
      if (mine === intent) void load(s, idx).catch(failFor(s));
    }, SETTLE_MS);
  };

  /** Read the patches the Library has no copy of. Reading a slot makes the pedal go to it, so this is only ever started by the user,
   *  with no unsaved edits, and the pedal is sent back to the patch it was on at the end. */
  const readAll = async (s: AmperoSession) => {
    const run = ++readRun;
    intent++;
    const total = get().names.length;
    const home = get().current;
    set({ scanning: true });
    let sinceSave = 0;
    const persist = () => {
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(get().summaries));
      } catch {
        /* storage full: the Library just reads again next time */
      }
    };
    for (let i = 0; i < total && run === readRun && session === s; i++) {
      if (get().names[i].trim() === "Empty") {
        set((st) => ({ summaryDone: i + 1, summaries: { ...st.summaries, [i]: { name: "Empty", order: [], modules: Array(12).fill(255), codes: [], on: [] } } }));
        continue;
      }
      if (get().summaries[i]?.name === get().names[i].trim() && get().summaries[i].codes.length) {
        set({ summaryDone: i + 1 });
        continue;
      }
      try {
        const patch = await s.patch(i);
        set((st) => ({ summaryDone: i + 1, summaries: { ...st.summaries, [i]: summaryOf(patch) } }));
      } catch {
        /* a patch that did not answer keeps its old summary; the next connect reads it again */
      }
      if (++sinceSave >= 25) {
        sinceSave = 0;
        persist();
      }
    }
    persist();
    await goHome(s, home);
  };

  /** After a walk through the patches: back to the one the user was on. */
  const goHome = async (s: AmperoSession, home: number | null) => {
    set({ scanning: false, backupProgress: null });
    if (home === null || session !== s) return;
    switchTo(home);
    const mine = intent;
    try {
      await s.select(home);
      // Awaited, so whoever asked for the walk finds the pedal free again when it resolves
      await new Promise((r) => setTimeout(r, SETTLE_MS));
      if (mine === intent) await load(s, home);
    } catch (e) {
      failFor(s)(e);
    }
  };

  const keepCopy = (slot: number, patch: Patch) => {
    if (!patch.raw) throw new Error("The slot could not be copied, so nothing more was written.");
    addBackup({ slot, name: patch.name, reason: "before-organize", raw: patch.raw });
    set({ backups: listBackups() });
  };
  const written = (slot: number, patch: Patch) => set((st) => ({ names: st.names.map((n, i) => (i === slot ? patch.name : n)), summaries: { ...st.summaries, [slot]: summaryOf(patch) } }));

  /**
   * Work that takes the pedal for itself: no edits, no reads, no patch changes meanwhile. Afterwards the names are read again and the
   * pedal goes back to the patch it was on (or the one `work` returns). Refused with unsaved edits.
   */
  const job = async (title: string, work: (s: AmperoSession) => Promise<number | void>, done = "Done, and read back from the pedal."): Promise<boolean> => {
    const s = session;
    const { current, edited, status, loading, scanning, saving, swapping, sceneLocked } = get();
    if (!s || current === null || status !== "ready" || edited || loading || scanning || saving || swapping || sceneLocked) {
      set({ notice: { ok: false, text: edited ? "Save or discard your changes first." : "The pedal is busy or not connected. Try again." } });
      return false;
    }
    intent++;
    set({ scanning: true, organizing: title, notice: null });
    let home = current;
    let ok = false;
    try {
      home = (await work(s)) ?? current;
      ok = true;
      set({ notice: done ? { ok: true, text: done } : null });
    } catch (e) {
      set({ notice: { ok: false, text: messageOf(e) } });
    }
    seen.clear();
    try {
      set({ names: await s.names() });
      localStorage.setItem(CACHE_KEY, JSON.stringify(get().summaries));
    } catch {
      /* the names read slot by slot stand until the next connect */
    }
    set({ organizing: null });
    await goHome(s, home);
    return ok;
  };

  /**
   * One look at the pedal: slot and scene every tick, the whole patch every PATCH_EVERY_MS. The slot is always asked first, and the
   * patch is only read for the slot the pedal is on, because reading any other slot would make the pedal go there.
   */
  const poll = async (forcePatch = false) => {
    const s = session;
    if (!s || polling || get().status !== "ready" || get().saving || get().scanning || get().loading || get().swapping) return;
    if (typeof document !== "undefined" && document.hidden && !forcePatch) return;
    if (pending.size || flushing || Date.now() - lastOwnWrite < OWN_WRITE_QUIET_MS) return;
    polling = true;
    const mine = intent;
    const wanted = () => mine === intent && session === s;
    try {
      const idx = await s.currentIndex(true);
      if (!wanted()) return;
      if (idx !== get().current) {
        if (get().pendingSwitch === null) {
          switchTo(idx);
          await load(s, idx).catch(failFor(s));
        }
        return;
      }
      if (!forcePatch && Date.now() - lastPatchRead < PATCH_EVERY_MS) return;
      const scene = await s.sceneIndex(true);
      if (!wanted()) return;
      set(sceneState(scene, get().patch?.scenes));
      const patch = await s.patch(idx, true, wanted);
      lastPatchRead = Date.now();
      if (!wanted() || pending.size || flushing || Date.now() - lastOwnWrite < OWN_WRITE_QUIET_MS) return;
      const now = get().patch;
      if (!now || fingerprint(patch) !== fingerprint(now)) {
        seen.set(idx, patch);
        set({ patch, edited: fingerprint(patch) !== baseline });
      }
    } catch {
      /* one missed answer is not worth an error banner; a cable pull is reported by the port event */
    } finally {
      polling = false;
    }
  };

  const startPolling = () => {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => void poll(), TICK_MS);
  };

  const doSelect = async (idx: number) => {
    const s = session;
    if (!s) return;
    switchTo(idx);
    const mine = intent;
    try {
      lastOwnWrite = Date.now();
      await s.select(idx);
      if (mine === intent) loadSoon(s, idx);
    } catch (e) {
      failFor(s)(e);
    }
  };

  const markEdited = (patch: Patch) => set({ patch, edited: fingerprint(patch) !== baseline });

  /** Send the waiting knob and volume values, oldest first, one at a time. Fast drags only send the latest of each. */
  const flush = () => {
    lastOwnWrite = Date.now();
    if (flushing) return;
    flushing = true;
    flushDone = (async () => {
      try {
        while (pending.size && session) {
          const [key, [a, b, v]] = pending.entries().next().value as [string, [number, number, number]];
          pending.delete(key);
          lastOwnWrite = Date.now();
          // slot -1 stands for the patch volume of scene `b`
          await (a < 0 ? session.setVolume(b, v) : session.setParam(a, b, v));
        }
      } catch (e) {
        if (session) fail(e);
      } finally {
        flushing = false;
        lastOwnWrite = Date.now();
      }
    })();
  };
  /** The session, when the shown patch is the pedal's and nothing else is using it. Edits made at any other time would hit the wrong patch. */
  const editable = () => {
    const { loading, saving, scanning, swapping, sceneLocked, patch } = get();
    return loading || saving || scanning || swapping || sceneLocked || !patch ? null : session;
  };

  /** Values of the knobs before footswitch actions moved them, by scene, slot and knob; forgotten when the patch is read again */
  const originals = new Map<string, number>();
  const runRules = (cc: number, gesture: Gesture) => {
    const { actionsOn, actionRules, current, patch, scene } = get();
    if (!actionsOn || current === null || !patch) return;
    for (const rule of actionRules[current] ?? []) {
      if (!ruleApplies(rule, cc, gesture, scene)) continue;
      for (const step of rule.steps) {
        const sid = patch.order[step.position];
        if (sid === undefined || patch.modules[sid] === 0xff) continue;
        const knob = modelByCode(patch.codes[sid]!)?.p.find((k) => k.id === step.paramId);
        if (!knob) continue;
        const now = get().patch!.params[scene]?.[sid]?.[step.paramId];
        if (now === undefined) continue;
        const key = `${scene}:${sid}:${step.paramId}`;
        if (!originals.has(key)) originals.set(key, now);
        get().setParam(sid, step.paramId, nextValue(step.op, now, step.amount, knob.min, knob.max, originals.get(key)!));
      }
    }
  };
  const detector = new GestureDetector(runRules, (key) => (get().actionRules[get().current ?? -1] ?? []).some((r) => triggerKey(r) === key && r.gesture === "double"));

  /**
   * The pedal announced new block states: a footswitch of the patch whose blocks changed was stepped on. Only the scene being played counts,
   * and not what the app itself just wrote. The announcement says nothing about holding or letting go, so each one is a press and a release.
   */
  const greetPedal = (s: AmperoSession) => {
    set({ lastPedal: "Greeting sent. Step on a footswitch that switches blocks." });
    s.greet().then(() => session === s && set({ pedalGreeted: true }), failFor(s));
  };
  const onPedalBlocks = (scene: number, states: number[]) => {
    const { pedalTriggers, patch, scene: now } = get();
    if (!patch) return;
    if (scene !== now || scene >= patch.scenes) {
      set({ lastPedal: `Pedal announced blocks of scene ${scene + 1}, but scene ${now + 1} is on screen: ignored.` });
      return;
    }
    const before = patch.onoff[scene]!;
    const changed = patch.order.flatMap((slot, position) => (patch.modules[slot] !== 0xff && (before[slot] ?? 0) !== (states[slot] ?? 0) ? [`${positionName(position)} ${states[slot] ? "on" : "off"}`] : []));
    if (Date.now() - lastOwnWrite < 500) {
      set({ lastPedal: `Pedal announced ${changed.join(", ") || "no change"} right after a write of the app: counted as an echo.` });
      markEdited({ ...patch, onoff: patch.onoff.map((row, i) => (i === scene ? states : row)) });
      return;
    }
    const controls = patch.raw ? readControls(patch.raw) : null;
    const pressed = pedalTriggers && controls ? pressedFootswitches(before, states, patch.order, controls.footswitches.map((f) => f.positions), (slot) => patch.modules[slot] !== 0xff) : [];
    set({
      lastPedal: !changed.length
        ? "Pedal announced its blocks: nothing changed."
        : !pedalTriggers
          ? `Pedal announced ${changed.join(", ")}. Listening is off.`
          : pressed.length
            ? `Pedal announced ${changed.join(", ")}: footswitch ${pressed.map((f) => f + 1).join(", ")} stepped on.`
            : `Pedal announced ${changed.join(", ")}, but no footswitch of this patch is set to switch that block: nothing runs. Give a footswitch the function "Effect slots" with that block.`,
    });
    markEdited({ ...patch, onoff: patch.onoff.map((row, i) => (i === scene ? states : row)) });
    for (const fs of pressed) {
      detector.input(PEDAL_KEY + fs, 127);
      detector.input(PEDAL_KEY + fs, 0);
    }
  };

  /** Put one recorded edit back to `value`, without recording it again. The pedal goes to the scene of the edit first. */
  const replay = async (e: Edit, value: number) => {
    if (flushing) await flushDone;
    const s = editable();
    const patch = get().patch;
    if (!s || !patch) return;
    if (get().scene !== e.scene) {
      set({ scene: e.scene });
      lastOwnWrite = Date.now();
      await s.setScene(e.scene).catch(failFor(s));
    }
    if (e.kind === "param") {
      const params = patch.params.map((sc, i) => (i === e.scene ? sc.map((slot, k) => (k === e.sid ? slot.map((v, q) => (q === e.paramId ? value : v)) : slot)) : sc));
      markEdited({ ...patch, params });
      pending.set(`${e.sid}:${e.paramId}`, [e.sid, e.paramId, value]);
      flush();
    } else if (e.kind === "volume") {
      markEdited({ ...patch, volumes: patch.volumes.map((v, i) => (i === e.scene ? value : v)) });
      pending.set(`volume:${e.scene}`, [-1, e.scene, value]);
      flush();
    } else {
      markEdited({ ...patch, onoff: patch.onoff.map((row, i) => (i === e.scene ? row.map((v, k) => (k === e.sid ? value : v)) : row)) });
      lastOwnWrite = Date.now();
      s.setBlock(e.paramId, value === 1).catch(failFor(s));
    }
  };

  return {
    status: "idle",
    error: null,
    port: "",
    firmware: "",
    names: [],
    current: null,
    patch: null,
    scene: 0,
    sceneLocked: false,
    canUndo: false,
    canRedo: false,
    actionRules: loadRules(),
    actionsOn: true,
    pedalTriggers: localStorage.getItem(PEDAL_TRIGGERS_KEY) === "1",
    lastPedal: null,
    pedalGreeted: false,
    setPedalTriggers(on) {
      set({ pedalTriggers: on });
      try {
        localStorage.setItem(PEDAL_TRIGGERS_KEY, on ? "1" : "0");
      } catch {
        /* the choice stays for this session */
      }
      if (on && session && get().status === "ready") greetPedal(session);
    },
    lastMidi: null,
    learning: false,
    learnedCc: null,
    setActionRules(slot, rules) {
      const next = { ...get().actionRules, [slot]: rules };
      if (rules.length === 0) delete next[slot];
      set({ actionRules: next });
      try {
        localStorage.setItem(RULES_KEY, JSON.stringify(next));
      } catch {
        /* storage full or off: the rules stay for this session */
      }
    },
    setActionsOn(on) {
      set({ actionsOn: on });
    },
    startLearn() {
      set({ learning: true, learnedCc: null });
    },
    stopLearn() {
      set({ learning: false });
    },
    edited: false,
    summaries: {},
    summaryDone: 0,
    pendingSwitch: null,
    saving: false,
    loading: false,
    swapping: false,
    organizing: null,
    notice: null,
    async organize(op) {
      try {
        planOp(op, get().names);
      } catch (e) {
        set({ notice: { ok: false, text: messageOf(e) } });
        return;
      }
      const current = get().current;
      await job("Starting…", async (s) => {
        await runOp(s, op, get().names, {
          backup: keepCopy,
          progress: (text) => set({ organizing: text }),
          written,
        });
        // Stay with the patch the user was on, wherever it went.
        if (op.kind === "move" && op.from === current) return op.to;
        if (op.kind === "swap" && (op.a === current || op.b === current)) return op.a === current ? op.b : op.a;
      });
    },
    globals: null,
    globalsBusy: false,
    globalsError: null,
    async loadGlobals() {
      const s = session;
      if (!s || get().status !== "ready" || get().globalsBusy || get().scanning) return;
      set({ globalsBusy: true, globalsError: null });
      try {
        const globals = await s.globals();
        if (session === s) set({ globals, globalsError: Object.keys(globals).length ? null : "The pedal did not answer with its settings." });
      } catch (e) {
        set({ globalsError: messageOf(e) });
      } finally {
        set({ globalsBusy: false });
      }
    },
    async setGlobal(addr, value) {
      const s = session;
      if (!s || get().status !== "ready" || get().globalsBusy || get().scanning || get().saving) return;
      set({ globalsBusy: true, globalsError: null });
      try {
        const bytes = await s.setGlobal(addr, value);
        if (session === s) set((st) => ({ globals: { ...st.globals, [groupOf(addr)]: bytes } }));
      } catch (e) {
        set({ globalsError: messageOf(e) });
      } finally {
        set({ globalsBusy: false });
      }
    },
    eq: null,
    async loadEq() {
      const s = session;
      if (!s || get().status !== "ready" || get().globalsBusy || get().scanning) return;
      set({ globalsBusy: true, globalsError: null });
      try {
        const eq = await s.eq();
        if (session === s) set({ eq });
      } catch (e) {
        set({ globalsError: messageOf(e) });
      } finally {
        set({ globalsBusy: false });
      }
    },
    async setEq(index, value) {
      const s = session;
      if (!s || get().status !== "ready" || get().globalsBusy || get().scanning || get().saving) return;
      set({ globalsBusy: true, globalsError: null });
      try {
        const eq = await s.setEq(index, value);
        if (session === s) set({ eq });
      } catch (e) {
        set({ globalsError: messageOf(e) });
      } finally {
        set({ globalsBusy: false });
      }
    },
    async findRef(code) {
      const hits: RefHit[] = [];
      const ok = await job("Reading patches…", async (s) => {
        const used = get().names.map((n, slot) => ({ n: n.trim(), slot })).filter(({ n }) => n !== "Empty");
        for (const [k, { n, slot }] of used.entries()) {
          set({ organizing: `Reading patch ${k + 1} of ${used.length}…` });
          const patch = await s.patch(slot);
          if (!patch.raw) throw new Error(`Patch ${slot + 1} could not be read.`);
          set((st) => ({ summaries: { ...st.summaries, [slot]: summaryOf(patch) } }));
          const preset = presetOfDump(patch.raw).slice();
          if (refsOf(preset).includes(code)) hits.push({ slot, name: n, preset });
        }
      }, "");
      return ok ? hits : null;
    },
    async replaceRef(from, to, hits, file) {
      let done = 0;
      return job("Relinking…", async (s) => {
        try {
          if (file) {
            set({ organizing: `Sending ${file.name}…` });
            const kind = file.kind === "ir" ? 0x0a100000 : 0x10000000;
            useAliases.getState().fromPedal(await sendUpload(s, file, to - kind, file.name));
          }
          for (const hit of hits) {
            set({ organizing: `Relinking patch ${done + 1} of ${hits.length}…` });
            const preset = relink(hit.preset, new Map([[from, to]]));
            written(hit.slot, await writePresetInto(s, hit.slot, preset, (before) => {
              // The patch must still be the one that was read, or its newer settings would be lost
              const now = before.raw && presetOfDump(before.raw);
              if (!now || now.some((v, i) => v !== hit.preset[i])) throw new Error(`Patch ${hit.slot + 1} changed since it was read. Find the patches again.`);
              keepCopy(hit.slot, before);
            }));
            done++;
          }
        } catch (e) {
          throw new Error(`${messageOf(e)} Relinked before that: ${done} of ${hits.length}.`);
        }
      });
    },
    importPreset: (slot, preset) =>
      job(`Writing slot ${slot + 1}…`, async (s) => {
        written(slot, await writePresetInto(s, slot, preset, (before) => keepCopy(slot, before)));
      }),
    async readSlot(slot) {
      let raw: Uint8Array | null = null;
      await job(`Reading slot ${slot + 1}…`, async (s) => {
        await s.select(slot);
        await new Promise((r) => setTimeout(r, 400));
        raw = (await s.patch(slot)).raw ?? null;
      }, "");
      return raw;
    },
    async installPack(presets, uploads) {
      const names = get().names;
      if (!presets.length || presets.some((p) => names[p.slot]?.trim() !== "Empty") || new Set(presets.map((p) => p.slot)).size !== presets.length) {
        set({ notice: { ok: false, text: "A pack only goes to empty slots, one preset each. Nothing was written." } });
        return false;
      }
      let sent = 0;
      let wrote = 0;
      const ok = await job("Installing…", async (s) => {
        try {
          for (const u of uploads) {
            set({ organizing: `Sending ${u.name}…` });
            useAliases.getState().fromPedal(await sendUpload(s, u.upload, u.slot, u.name));
            sent++;
          }
          for (const p of presets) {
            set({ organizing: `Writing slot ${p.slot + 1}…` });
            written(p.slot, await writePresetInto(s, p.slot, p.preset, (before) => keepCopy(p.slot, before)));
            wrote++;
          }
        } catch (e) {
          throw new Error(`${messageOf(e)} Done before that: ${sent} of ${uploads.length} files, ${wrote} of ${presets.length} presets.`);
        }
      });
      return ok;
    },
    upload: (file, slot, name) =>
      job(`Sending ${name}…`, async (s) => {
        useAliases.getState().fromPedal(await sendUpload(s, file, slot, name));
      }, "Sent, and listed by the pedal."),
    cancelScan() {
      readRun++;
    },
    backups: listBackups(),
    backupProgress: null,
    refreshBackups: () => set({ backups: listBackups() }),
    importSummaries(items) {
      const next = { ...get().summaries };
      for (const it of items) next[it.slot] = summaryOf(parsePatch(it.raw));
      set({ summaries: next });
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(next));
      } catch {
        /* storage full */
      }
    },
    scanning: false,

    async backupAll() {
      const s = session;
      const { names, current, edited, status } = get();
      if (!s || edited || status !== "ready" || get().loading || get().scanning || get().backupProgress) return;
      const run = ++readRun;
      intent++;
      const slots = names.map((n, i) => ({ n: n.trim(), i })).filter(({ n }) => n !== "Empty");
      set({ scanning: true, backupProgress: { done: 0, total: slots.length } });
      const items: { slot: number; name: string; raw: Uint8Array }[] = [];
      try {
        for (const [k, { i, n }] of slots.entries()) {
          if (run !== readRun) return; // cancelled: no partial file
          const p = await s.patch(i);
          if (p.raw) items.push({ slot: i, name: n, raw: p.raw });
          set((st) => ({ summaries: { ...st.summaries, [i]: summaryOf(p) } }));
          set({ backupProgress: { done: k + 1, total: slots.length } });
        }
        const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
        downloadBackupZip(stamp, items, get().firmware, useAliases.getState().all);
      } catch (e) {
        failFor(s)(e);
      } finally {
        await goHome(s, current);
      }
    },

    async scanAll() {
      if (!session || get().edited || get().loading || get().scanning || get().status !== "ready") return;
      await readAll(session);
    },

    async setModel(position, code) {
      const s = session;
      const { patch, current, loading, saving, scanning, swapping, sceneLocked } = get();
      if (!s || !patch || current === null || loading || saving || scanning || sceneLocked) return;
      const sid = patch.order[position];
      if (patch.codes[sid] === code) return;
      models.set(sid, [patch.modules[sid], code]);
      lastOwnWrite = Date.now();
      clearHistory();
      set({ swapping: true, edited: true, patch: { ...patch, codes: patch.codes.map((c, i) => (i === sid ? code : c)) } });
      if (swapping) return; // the loop already running takes it from the queue
      const mine = intent;
      const wanted = () => mine === intent && session === s;
      try {
        await flushDone;
        while (wanted()) {
          const next = models.entries().next().value;
          if (next) {
            const [slot, [module, model]] = next;
            models.delete(slot);
            lastOwnWrite = Date.now();
            await s.setModel(slot, module, model);
            continue;
          }
          const read = await s.patch(current, true, wanted);
          if (!wanted()) return;
          if (models.size) continue;
          lastOwnWrite = Date.now();
          seen.set(current, read);
          set({ patch: read, swapping: false, edited: fingerprint(read) !== baseline });
          return;
        }
      } catch (e) {
        if (wanted()) {
          models.clear();
          set({ swapping: false });
          failFor(s)(e);
        }
      }
    },

    async connect(silent = false) {
      if (get().status === "connecting" || get().status === "reading") return false;
      set(silent ? { error: null } : { error: null, status: "connecting" });
      try {
        const s = await open();
        session?.close();
        session = s;
        intent++;
        pending.clear();
        models.clear();
        set({ swapping: false, loading: false, globals: null, globalsError: null, eq: null });
        seen.clear();
        // Edits not saved when the connection dropped are still in the pedal's edit buffer: keep the stored copy to compare with.
        const unsaved = get().edited ? baselineSlot : null;
        set({ port: s.portName, status: "reading" });
        set({ firmware: await s.firmware(true) });
        const idx = await s.currentIndex(true);
        set({ names: await s.names(true), summaries: loadCache() });
        await load(s, idx, { keep: unsaved === idx });
        set({ status: "ready", pedalTuner: false });
        if (get().pedalTriggers) greetPedal(s);
        // Names of the loaded IRs and NAM models, after the screens are up. Without an answer the catalog names stay.
        void s.userNames().then((names) => session === s && useAliases.getState().fromPedal(names)).catch(() => {});
        s.subscribe((e) => {
          if (e.type === "disconnected") {
            if (session !== s) return;
            s.close();
            session = null;
            intent++;
            if (pollTimer) clearInterval(pollTimer);
            set({ status: "error", pedalTuner: false, loading: false, swapping: false, error: "The Ampero was unplugged. Looking for it again…" });
          } else if (e.type === "program") {
            set({ lastMidi: `Program Change ${e.program}` });
            setTimeout(() => void poll(true), 60);
          } else if (e.type === "onoff") {
            onPedalBlocks(e.scene, e.states);
          } else if (e.type === "cc") {
            set({ lastMidi: `Control Change ${e.cc} = ${e.value} (channel ${e.channel})` });
            if (get().learning && e.value >= 64) set({ learning: false, learnedCc: e.cc });
            else if (!get().learning) detector.input(e.cc, e.value);
          } else if (e.type === "scene") {
            set({ lastMidi: `Scene ${e.scene + 1}` });
            set(sceneState(e.scene, get().patch?.scenes));
            setTimeout(() => void poll(true), 30);
          }
        });
        startPolling();
        return true;
      } catch (e) {
        fail(e);
        return false;
      }
    },

    async autoConnect() {
      const found = await get().connect();
      if (retryTimer) clearInterval(retryTimer);
      retryTimer = setInterval(() => {
        if (get().status === "error" || get().status === "idle") void get().connect(true);
      }, RETRY_MS);
      return found;
    },

    stopAuto() {
      if (retryTimer) clearInterval(retryTimer);
      retryTimer = null;
    },

    async select(idx) {
      if (!session || idx === get().current || get().scanning || get().saving) return;
      if (get().edited) {
        set({ pendingSwitch: idx });
        return;
      }
      await doSelect(idx);
    },

    async step(delta) {
      const { current, names } = get();
      if (current === null || !names.length) return;
      await get().select((current + delta + names.length) % names.length);
    },

    async answerPending(choice) {
      const target = get().pendingSwitch;
      if (target === null) return;
      if (choice === "cancel") {
        set({ pendingSwitch: null });
        return;
      }
      if (choice === "save") {
        await get().save();
        if (get().edited) return; // the save failed: stay where we are
      }
      if (get().saving) return;
      const left = get().current;
      if (left !== null && choice === "discard") seen.delete(left);
      set({ pendingSwitch: null, edited: false });
      await doSelect(target);
    },

    async save() {
      clearHistory();
      const s = editable();
      const { current } = get();
      if (!s || current === null) return;
      set({ saving: true });
      try {
        // Knob values still on their way are part of what is being saved.
        await flushDone;
        const patch = get().patch;
        if (!patch) return;
        // The patch as it is stored on the pedal now is copied first. Without the copy nothing is written.
        if (baselineRaw) {
          try {
            addBackup({ slot: current, name: baselineName, reason: "before-save", raw: baselineRaw });
            set({ backups: listBackups() });
          } catch {
            throw new AmperoError("backup", "A copy of the patch could not be kept on this computer, so nothing was saved.");
          }
        }
        lastOwnWrite = Date.now();
        await s.save(current, patch.name);
        const names = await s.names();
        const stored = await s.patch(current);
        set((st) => ({ names, summaries: { ...st.summaries, [current]: summaryOf(stored) } }));
        if (fingerprint(stored) !== fingerprint(patch)) throw new AmperoError("verify", "The pedal did not keep every change. Nothing else was touched.");
        adopt(current, stored, get().scene);
      } catch (e) {
        set({ error: messageOf(e) });
      } finally {
        set({ saving: false });
      }
    },

    async discard() {
      const c = get().current;
      if (c === null) return;
      pending.clear();
      seen.delete(c);
      const s = session;
      if (!s) return;
      // The pedal does not reload the patch it is already on (checked on a real Stomp II), so it steps to the next one and back
      intent++;
      const mine = intent;
      set({ edited: false, loading: true });
      lastOwnWrite = Date.now();
      try {
        await s.select(c === 0 ? 1 : c - 1);
        await new Promise((r) => setTimeout(r, 300));
      } catch (e) {
        return failFor(s)(e);
      }
      // Another patch was chosen meanwhile: that choice stands
      if (mine === intent && session === s) await doSelect(c);
    },

    async undo() {
      const e = history.pop();
      if (!e) return;
      future.push(e);
      syncHistory();
      await replay(e, e.from);
    },

    async redo() {
      const e = future.pop();
      if (!e) return;
      history.push(e);
      syncHistory();
      await replay(e, e.to);
    },

    setScene(scene) {
      const { loading, saving, scanning, swapping, patch } = get();
      const s = session;
      if (!s || loading || saving || scanning || swapping || !patch) return;
      set({ scene, sceneLocked: false });
      lastOwnWrite = Date.now();
      s.setScene(scene).catch(failFor(s));
    },

    setBlock(position, on) {
      const s = editable();
      const { patch, scene } = get();
      if (!s || !patch) return;
      const sid = patch.order[position];
      record({ key: `block:${sid}`, scene, kind: "block", sid, paramId: position, from: patch.onoff[scene]?.[sid] ? 1 : 0, to: on ? 1 : 0 });
      const onoff = patch.onoff.map((row, s) => (s === scene ? row.map((v, i) => (i === sid ? (on ? 1 : 0) : v)) : row));
      markEdited({ ...patch, onoff });
      lastOwnWrite = Date.now();
      s.setBlock(position, on).catch(failFor(s));
    },

    pedalTuner: false,
    setPedalTuner(on) {
      if (!session || get().status !== "ready") return;
      set({ pedalTuner: on });
      session.setTuner(on).catch(failFor(session));
    },

    createTone: (recipe, slot) =>
      job(
        `Creating ${recipe.title}…`,
        async (s) => {
          if (get().names[slot]?.trim() !== "Empty") throw new Error("A tone only goes to an empty slot.");
          const open = async (i: number) => {
            await s.select(i);
            await pause(SETTLE_MS);
            return s.patch(i);
          };
          const empty = await open(slot);
          if (!empty.raw) throw new Error("The slot could not be read, so nothing was written.");
          const plan = planTone(recipe, presetOfDump(empty.raw), allModels());
          keepCopy(slot, empty);
          await writePresetInto(s, slot, plan.preset, () => {});
          // Scenes 2 and 3 are set on the pedal, as a player would, and saved
          for (let scene = 0; scene < 3; scene++) {
            const v = plan.scenes[scene]!;
            set({ organizing: `Setting scene ${scene + 1} of 3…` });
            await s.setScene(scene);
            await pause(SETTLE_MS * 2);
            if ((await s.sceneIndex()) !== scene) throw new Error("The pedal did not change scene. The slot is half made: create it again in another one.");
            for (const b of v.on) {
              await s.setBlock(b.pos, b.on);
              await pause(60);
            }
            for (const k of v.params) {
              await s.setParam(k.slot, k.id, k.value);
              await pause(60);
            }
            await s.setVolume(scene, v.volume);
            await pause(150);
          }
          await s.setScene(0);
          await pause(SETTLE_MS * 2);
          await s.save(slot, recipe.name);
          await pause(SETTLE_MS * 2);
          await open(slot === 0 ? 1 : slot - 1);
          const stored = await open(slot);
          const kept = plan.scenes.every((v, scene) => stored.volumes[scene] === v.volume && v.on.every((b) => (stored.onoff[scene]![b.slot] === 1) === b.on) && v.params.every((k) => Math.abs(stored.params[scene]![k.slot]![k.id]! - k.value) < 0.05));
          written(slot, stored);
          if (!kept) throw new Error(`Slot ${slot + 1} was written, but a scene did not keep every value. Check it on the pedal.`);
          return slot;
        },
        `Done: slot ${slot + 1} "${recipe.name}", read back from the pedal.`,
      ),

    setOrder(order) {
      clearHistory();
      const s = editable();
      const { patch } = get();
      if (!s || !patch) return;
      markEdited({ ...patch, order: [...order] });
      lastOwnWrite = Date.now();
      s.setOrder(order).catch(failFor(s));
    },

    setVolume(volume) {
      const { patch, scene } = get();
      if (!editable() || !patch) return;
      const value = Math.round(Math.min(100, Math.max(0, volume)));
      record({ key: "volume", scene, kind: "volume", sid: 0, paramId: 0, from: patch.volumes[scene] ?? value, to: value });
      markEdited({ ...patch, volumes: patch.volumes.map((v, i) => (i === scene ? value : v)) });
      pending.set(`volume:${scene}`, [-1, scene, value]);
      flush();
    },

    setParam(sid, paramId, value) {
      const { patch, scene } = get();
      if (!editable() || !patch) return;
      // The Ampero Mini's firmware has stopped on a write to a knob the model does not have (a reported assert), so only knobs the
      // model's table lists are sent, clamped to the range the editor shows.
      const knob = modelByCode(patch.codes[sid])?.p.find((k) => k.id === paramId);
      if (!knob) return;
      // The pedal keeps float32: hold the same number here, or the read-back after a Save would look different.
      value = Math.fround(Math.min(knob.max, Math.max(knob.min, value)));
      record({ key: `${sid}:${paramId}`, scene, kind: "param", sid, paramId, from: patch.params[scene]?.[sid]?.[paramId] ?? value, to: value });
      const params = patch.params.map((sc, s) => (s === scene ? sc.map((slot, i) => (i === sid ? slot.map((v, k) => (k === paramId ? value : v)) : slot)) : sc));
      markEdited({ ...patch, params });
      pending.set(`${sid}:${paramId}`, [sid, paramId, value]);
      flush();
    },
  };
});

/** The window is closing or reloading: stop asking and let go of the ports, so the pedal is not left in the middle of an exchange. */
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    if (pollTimer) clearInterval(pollTimer);
    if (retryTimer) clearInterval(retryTimer);
    if (loadTimer) clearTimeout(loadTimer);
    pending.clear();
    session?.close();
    session = null;
  });
}

/** The name of the pedal the patch on screen came from: the Stomp until a patch with more scenes says it is a Stage or an Ampero II */
export const useAmperoModel = () => useAmpero((s) => (s.patch ? deviceOfScenes(s.patch.scenes)?.name : null) ?? "Ampero II Stomp");
