import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { modelByCode } from "@/ampero/catalog";
import { GESTURES, OPS, PEDAL_GESTURES, type Op, type Rule, type Step } from "@/ampero/actions";
import { readControls } from "@/ampero/lib/stage.mjs";
import { positionName } from "@/ampero/lib/patch.mjs";
import { useAmpero } from "@/state/ampero";

/** One empty list for every render: a new [] each time makes the selector see a change on every render, and React stops */
const NO_RULES: Rule[] = [];

const field = "rounded-md border bg-background/60 px-2 py-1";

/**
 * Footswitch actions of the patch on screen: a press of a MIDI controller (or of the pedal, if it sends a Control Change) moves knobs by a
 * step, a percentage or to a value, never past the knob's limits. The pedal in itself is not known to send a message for its own
 * footswitches: the line "Last MIDI message" shows what arrives, so a press can be checked.
 */
export function FootswitchActions() {
  const s = useAmpero(useShallow((st) => ({ current: st.current, patch: st.patch, rules: st.current === null ? NO_RULES : (st.actionRules[st.current] ?? NO_RULES), on: st.actionsOn, last: st.lastMidi, learning: st.learning, learned: st.learnedCc, setRules: st.setActionRules, setOn: st.setActionsOn, pedal: st.pedalTriggers, setPedal: st.setPedalTriggers, lastPedal: st.lastPedal, startLearn: st.startLearn, stopLearn: st.stopLearn })));
  const blocks = useMemo(() => (s.patch ? s.patch.order.map((sid, position) => ({ sid, position })).filter(({ sid }) => s.patch!.modules[sid] !== 0xff) : []), [s.patch]);
  const fsList = useMemo(() => (s.patch?.raw ? (readControls(s.patch.raw)?.footswitches ?? []) : []), [s.patch?.raw]);
  if (s.current === null || !s.patch) return null;
  const slot = s.current;
  const patch = s.patch;
  const set = (rules: Rule[]) => s.setRules(slot, rules);
  const change = (id: string, fn: (r: Rule) => Rule) => set(s.rules.map((r) => (r.id === id ? fn(r) : r)));
  const newRule = (): Rule => ({ id: crypto.randomUUID(), cc: s.learned ?? 20, gesture: "single", scenes: [], steps: [{ position: blocks[0]?.position ?? 0, paramId: 0, op: "add", amount: 10 }] });
  const knobs = (position: number) => {
    const sid = patch.order[position];
    return sid === undefined ? [] : (modelByCode(patch.codes[sid]!)?.p ?? []);
  };
  const setStep = (r: Rule, i: number, step: Partial<Step>) => ({ ...r, steps: r.steps.map((x, k) => (k === i ? { ...x, ...step } : x)) });

  return (
    <section aria-label="Footswitch actions" data-testid="footswitch-actions" className="glass-float grid shrink-0 gap-3 rounded-xl p-4 text-xs">
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="text-sm font-semibold">Footswitch actions</h2>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={s.on} onChange={(e) => s.setOn(e.target.checked)} /> On
        </label>
        <label className="flex items-center gap-1.5" title="Sends the editor's greeting so the pedal announces its footswitch presses. Only presses of footswitches that switch blocks are announced: single and double, no hold.">
          <input type="checkbox" checked={s.pedal} onChange={(e) => s.setPedal(e.target.checked)} /> Listen to the pedal's footswitches
        </label>
        <span className="text-silkscreen-3">Last MIDI message: {s.last ?? "none yet"}</span>
        {s.pedal && (
          <span className="basis-full text-silkscreen-2" data-testid="pedal-note">
            Pedal: {s.lastPedal ?? "waiting for a footswitch…"}
          </span>
        )}
        <button type="button" onClick={() => set([...s.rules, newRule()])} className="ml-auto rounded-pill bg-white/10 px-3 py-1.5 hover:bg-white/20">
          Add action
        </button>
      </header>
      {s.rules.length === 0 && <p className="text-silkscreen-3">No action for this patch. Add one, press Learn, and step on the controller. Actions belong to the patch slot.</p>}
      {s.rules.map((r) => (
        <div key={r.id} className="grid gap-2 rounded-lg bg-white/5 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={r.source === "pedal" ? "pedal" : "midi"}
              onChange={(e) => change(r.id, (x) => (e.target.value === "pedal" ? { ...x, source: "pedal", fs: x.fs ?? 0, gesture: PEDAL_GESTURES.includes(x.gesture) ? x.gesture : "single" } : { ...x, source: "midi" }))}
              className={field}
              aria-label="Source"
            >
              <option value="midi">MIDI controller</option>
              <option value="pedal">Pedal footswitch</option>
            </select>
            {r.source === "pedal" ? (
              <select value={r.fs ?? 0} onChange={(e) => change(r.id, (x) => ({ ...x, fs: Number(e.target.value) }))} className={field} aria-label="Footswitch">
                {Array.from({ length: Math.max(fsList.length, 3) }, (_, i) => (
                  <option key={i} value={i}>
                    FS{i + 1}
                    {fsList[i] && fsList[i]!.positions.length > 0 ? ` (${fsList[i]!.positions.map(positionName).join(", ")})` : fsList[i] ? ` (${fsList[i]!.name})` : ""}
                  </option>
                ))}
              </select>
            ) : (
              <>
                <label className="flex items-center gap-1.5">
                  Control Change
                  <input type="number" min={0} max={127} value={r.cc} onChange={(e) => change(r.id, (x) => ({ ...x, cc: Math.min(127, Math.max(0, Number(e.target.value) || 0)) }))} className={`${field} w-16`} />
                </label>
                <button type="button" onClick={() => (s.learning ? s.stopLearn() : s.startLearn())} className="rounded-pill bg-white/10 px-3 py-1 hover:bg-white/20">
                  {s.learning ? "Press the controller… (cancel)" : "Learn"}
                </button>
                {s.learned !== null && !s.learning && (
                  <button type="button" onClick={() => change(r.id, (x) => ({ ...x, cc: s.learned! }))} className="rounded-pill bg-white/10 px-3 py-1 hover:bg-white/20">
                    Use CC {s.learned}
                  </button>
                )}
              </>
            )}
            <select value={r.gesture} onChange={(e) => change(r.id, (x) => ({ ...x, gesture: e.target.value as Rule["gesture"] }))} className={field} aria-label="Gesture">
              {GESTURES.filter((g) => r.source !== "pedal" || PEDAL_GESTURES.includes(g.id)).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
            <span className="flex items-center gap-1">
              Scenes:
              {Array.from({ length: patch.scenes }, (_, n) => (
                <label key={n} className="flex items-center gap-0.5">
                  <input type="checkbox" checked={r.scenes.includes(n)} onChange={(e) => change(r.id, (x) => ({ ...x, scenes: e.target.checked ? [...x.scenes, n].sort() : x.scenes.filter((v) => v !== n) }))} />
                  {n + 1}
                </label>
              ))}
              <span className="text-silkscreen-3">{r.scenes.length === 0 ? "(all)" : ""}</span>
            </span>
            <button type="button" onClick={() => set(s.rules.filter((x) => x.id !== r.id))} className="ml-auto text-silkscreen-3 hover:text-silkscreen">
              Remove
            </button>
          </div>
          {r.steps.map((st, i) => {
            const list = knobs(st.position);
            return (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <select value={st.position} onChange={(e) => change(r.id, (x) => setStep(x, i, { position: Number(e.target.value), paramId: 0 }))} className={field} aria-label="Block">
                  {blocks.map(({ sid, position }) => (
                    <option key={sid} value={position}>
                      {positionName(position)} {modelByCode(patch.codes[sid]!)?.n ?? `block ${position + 1}`}
                    </option>
                  ))}
                </select>
                <select value={st.paramId} onChange={(e) => change(r.id, (x) => setStep(x, i, { paramId: Number(e.target.value) }))} className={field} aria-label="Knob">
                  {list.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.n}
                    </option>
                  ))}
                </select>
                <select value={st.op} onChange={(e) => change(r.id, (x) => setStep(x, i, { op: e.target.value as Op }))} className={field} aria-label="Operation">
                  {OPS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
                {st.op !== "restore" && <input type="number" value={st.amount} onChange={(e) => change(r.id, (x) => setStep(x, i, { amount: Number(e.target.value) || 0 }))} className={`${field} w-20`} aria-label="Amount" />}
                <button type="button" onClick={() => change(r.id, (x) => ({ ...x, steps: x.steps.filter((_, k) => k !== i) }))} className="text-silkscreen-3 hover:text-silkscreen" aria-label="Remove step">
                  ×
                </button>
              </div>
            );
          })}
          <button type="button" onClick={() => change(r.id, (x) => ({ ...x, steps: [...x.steps, { position: blocks[0]?.position ?? 0, paramId: 0, op: "add", amount: 10 }] }))} className="w-fit text-silkscreen-3 hover:text-silkscreen">
            + Add a knob
          </button>
        </div>
      ))}
    </section>
  );
}
