// The MIDI messages a patch sends: when it is loaded, and from each footswitch. They live in the stored patch, so a change rewrites the
// slot with the editor's import command (copy kept, read back).
import { useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { MIDI_OFF, MIDI_PC, presetMidi, presetOfDump, presetProblem, withPresetMidi, type MidiMessage } from "@/ampero/lib/files.mjs";
import { useAmpero } from "@/state/ampero";

const GROUPS = [
  { title: "When the patch is loaded", rows: [9, 10, 11, 12, 13, 14] },
  { title: "Footswitch 1", rows: [0, 1, 2] },
  { title: "Footswitch 2", rows: [3, 4, 5] },
  { title: "Footswitch 3", rows: [6, 7, 8] },
];

export function PatchMidi() {
  const s = useAmpero(useShallow((st) => ({ current: st.current, patch: st.patch, edited: st.edited, ready: st.status === "ready", busy: st.scanning || st.saving || st.loading || st.swapping, name: st.current === null ? "" : (st.names[st.current]?.trim() ?? "") })));
  // Kept here: the rows are remade when the slot is read back
  const [result, setResult] = useState<string | null>(null);
  if (!s.ready || s.current === null || !s.patch?.raw) return null;
  const preset = presetOfDump(s.patch.raw);
  const problem = presetProblem(preset);
  return (
    <section aria-label="Patch MIDI" className="glass-float flex flex-col gap-3 rounded-2xl p-5">
      <div className="flex items-center gap-3">
        <h2 className="text-lg font-semibold">MIDI messages of patch {String(s.current + 1).padStart(3, "0")} {s.name}</h2>
        <span className="text-xs text-led-warn">experimental</span>
      </div>
      {problem ? <p className="text-xs text-led-warn">{problem}</p> : <Rows key={`${s.current}:${preset.subarray(-45).join()}`} slot={s.current} preset={preset} locked={s.busy || s.edited} edited={s.edited} onResult={setResult} />}
      {result && <p role="status" className="text-xs text-silkscreen-2">{result}</p>}
    </section>
  );
}

function Rows({ slot, preset, locked, edited, onResult }: { slot: number; preset: Uint8Array; locked: boolean; edited: boolean; onResult: (text: string | null) => void }) {
  const stored = useMemo(() => presetMidi(preset), [preset]);
  const [rows, setRows] = useState(stored);
  const importPreset = useAmpero((st) => st.importPreset);
  const changed = JSON.stringify(rows) !== JSON.stringify(stored);
  const change = (i: number, m: Partial<MidiMessage>) => setRows((r) => r.map((x, k) => (k === i ? { ...x, ...m } : x)));
  const on = (i: number, channel: number) => change(i, channel === MIDI_OFF ? { channel } : rows[i].channel === MIDI_OFF ? { channel, command: Math.min(rows[i].command, MIDI_PC), value: Math.min(rows[i].value, 127) } : { channel });
  const number = (v: string, max: number) => Math.max(0, Math.min(max, Math.round(Number(v)) || 0));
  const save = async () => {
    onResult(null);
    if (!confirm(`Rewrite slot ${slot + 1} with these MIDI messages?\n\nExperimental: not yet tested on this pedal. A copy of the patch is kept in Device › Backups.`)) return;
    await importPreset(slot, withPresetMidi(preset, rows));
    onResult(useAmpero.getState().notice?.text ?? "Nothing was written.");
  };
  const field = "rounded-md border bg-background/60 px-2 py-1 disabled:opacity-40";
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(24rem,1fr))] gap-x-8 gap-y-4">
        {GROUPS.map((g) => (
          <fieldset key={g.title} className="flex flex-col gap-1">
            <legend className="mb-1 text-xs font-semibold text-silkscreen-2">{g.title}</legend>
            {g.rows.map((i, n) => {
              const m = rows[i];
              const off = m.channel === MIDI_OFF;
              const pc = m.command === MIDI_PC;
              const label = `${g.title}, message ${n + 1}`;
              return (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-4 text-xs text-silkscreen-3">{n + 1}</span>
                  <select aria-label={`${label}: channel`} value={m.channel} onChange={(e) => on(i, Number(e.target.value))} className={`${field} w-28`}>
                    <option value={MIDI_OFF} className="bg-neutral-900">Off</option>
                    {Array.from({ length: 16 }, (_, c) => <option key={c} value={c} className="bg-neutral-900">Channel {c + 1}</option>)}
                  </select>
                  <select aria-label={`${label}: type`} disabled={off} value={pc ? "pc" : "cc"} onChange={(e) => change(i, { command: e.target.value === "pc" ? MIDI_PC : 0 })} className={`${field} w-16`}>
                    <option value="cc" className="bg-neutral-900">CC</option>
                    <option value="pc" className="bg-neutral-900">PC</option>
                  </select>
                  <input type="number" aria-label={`${label}: controller`} disabled={off || pc} value={off || pc ? "" : m.command} min={0} max={127} onChange={(e) => change(i, { command: number(e.target.value, 127) })} className={`${field} w-20`} />
                  <input type="number" aria-label={`${label}: value`} disabled={off} value={off ? "" : m.value} min={0} max={127} onChange={(e) => change(i, { value: number(e.target.value, 127) })} className={`${field} w-20`} />
                </div>
              );
            })}
          </fieldset>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <span className="text-xs text-silkscreen-3">{edited ? "Save or discard the patch changes first." : "Columns: channel, type, controller number, value (program number for PC)."}</span>
        <span className="flex-1" />
        <button type="button" disabled={!changed} onClick={() => { setRows(stored); onResult(null); }} className="rounded-pill px-3 py-1.5 text-silkscreen-3 disabled:opacity-40">Undo</button>
        <button type="button" disabled={!changed || locked} onClick={() => void save()} className="rounded-pill bg-white px-4 py-1.5 font-semibold text-black disabled:opacity-40">Write to the patch</button>
      </div>
    </>
  );
}
