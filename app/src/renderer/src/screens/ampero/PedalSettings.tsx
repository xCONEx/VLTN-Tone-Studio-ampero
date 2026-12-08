// The pedal's global settings, as the editor's pages: MIDI first. Reading changes nothing; each change is read back from the pedal.
import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { GROUPS, groupOf, paramValue, type GlobalParam } from "@/ampero/lib/globals.mjs";
import { useAmpero } from "@/state/ampero";
import { GlobalEq } from "./GlobalEq";

export function PedalSettings() {
  const s = useAmpero(useShallow((st) => ({ ready: st.status === "ready", globals: st.globals, busy: st.globalsBusy, error: st.globalsError, load: st.loadGlobals, set: st.setGlobal })));
  const [tab, setTab] = useState(GROUPS[0].id);
  const group = GROUPS.find((g) => g.id === tab);
  const { ready, globals, load } = s;
  useEffect(() => {
    if (ready && !globals) void load();
  }, [ready, globals, load]);

  return (
    <section aria-label="Pedal settings" className="glass-float flex flex-col gap-3 rounded-2xl p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">Pedal settings</h2>
        <span className="text-xs text-led-warn">experimental</span>
        <span role="status" className="text-xs text-silkscreen-3">{s.busy ? "Talking to the pedal…" : ""}</span>
        <span className="flex-1" />
        <button type="button" disabled={!ready || s.busy} onClick={() => void load()} className="rounded-pill bg-white/10 px-4 py-1.5 enabled:hover:bg-white/20 disabled:opacity-40">Read again</button>
      </div>
      <p className="text-xs text-silkscreen-3">These act on the whole pedal and are kept at once. Note a value before changing it.</p>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Settings page">
        {[...GROUPS, { id: "eq", title: "Global EQ" }].map((g) => (
          <button key={g.id} type="button" aria-pressed={tab === g.id} onClick={() => setTab(g.id)} className={`rounded-md px-3 py-1 text-xs ${tab === g.id ? "bg-white text-black" : "bg-white/8 text-silkscreen-2 hover:bg-white/15"}`}>{g.title}</button>
        ))}
      </div>
      {s.error && <p role="alert" className="text-xs text-led-warn">{s.error}</p>}
      {!group && <GlobalEq />}
      {group && <ul className="grid grid-cols-[repeat(auto-fill,minmax(20rem,1fr))] gap-x-8">
        {group.params.map((p) => {
          const value = paramValue(p, globals?.[groupOf(p.addr)]);
          return (
            <li key={p.addr} className="flex h-11 items-center justify-between gap-3 border-b border-white/8">
              <span>{p.name}</span>
              {value === null ? <span className="text-xs text-silkscreen-3">{ready ? "not read" : "not connected"}</span> : <Control p={p} value={value} disabled={s.busy || !ready} onChange={(v) => void s.set(p.addr, v)} />}
            </li>
          );
        })}
      </ul>}
    </section>
  );
}

function Control({ p, value, disabled, onChange }: { p: GlobalParam; value: number; disabled: boolean; onChange: (v: number) => void }) {
  if (p.switch)
    return (
      <button type="button" role="switch" aria-label={p.name} aria-checked={value === 1} disabled={disabled} onClick={() => onChange(value === 1 ? 0 : 1)} className={`flex h-5 w-9 items-center rounded-full p-0.5 disabled:opacity-50 ${value === 1 ? "bg-led-on" : "bg-white/20"}`}>
        <span className={`size-4 rounded-full bg-white transition ${value === 1 ? "translate-x-4" : ""}`} />
      </button>
    );
  // A value the list does not have means the list may not match this pedal: show it, but offer nothing to write over it
  if (p.options && !p.options[value]) return <span className="text-xs text-led-warn" title="This pedal reports a value the app does not know, so the setting is left as it is">Unknown value ({value}), left as it is</span>;
  if (p.options)
    return (
      <select aria-label={p.name} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} className="w-44 rounded-md border bg-background/60 px-2 py-1">
        {p.options.map((o, i) => (
          <option key={o} value={i} className="bg-neutral-900">{o}</option>
        ))}
      </select>
    );
  const [min, max] = p.range!;
  // A number is sent when it is confirmed, not on every keystroke
  const commit = (el: HTMLInputElement) => {
    const v = Math.round(Number(el.value));
    if (el.value !== "" && v >= min && v <= max && v !== value) onChange(v);
    else el.value = String(value);
  };
  return (
    <span className="flex items-center gap-1">
      <input key={value} type="number" aria-label={p.name} defaultValue={value} min={min} max={max} disabled={disabled} onBlur={(e) => commit(e.target)} onKeyDown={(e) => e.key === "Enter" && commit(e.currentTarget)} className="w-20 rounded-md border bg-background/60 px-2 py-1 text-right" />
      <span className="w-6 text-xs text-silkscreen-3">{p.unit?.trim()}</span>
    </span>
  );
}
