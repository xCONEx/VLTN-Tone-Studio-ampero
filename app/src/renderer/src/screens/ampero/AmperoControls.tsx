import type { KnobLook } from "./pedal-look";
import { formatValue, type AmperoKnob } from "@/ampero/catalog";
import { paramHelp } from "@/ampero/param-help";
import { Dial } from "./Dial";
import { Help } from "./Help";

/** The on/off pill of a block. `light` text for dark surfaces. */
export function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex items-center gap-2 rounded-pill bg-[rgb(10_10_12/0.62)] py-[3px] pr-2.5 pl-1 text-xs text-silkscreen-2 shadow-[inset_0_0_0_1px_var(--glass-edge)]">
      <span className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${on ? "bg-led-on" : "bg-white/20"}`}>
        <span className={`size-4 rounded-full bg-white transition ${on ? "translate-x-4" : ""}`} />
      </span>
      {label}
    </button>
  );
}

/** A knob, a list of options or a switch, whichever the editor defines for this parameter. */
export function KnobControl({ knob, value, onChange, size, ink, look }: { knob: AmperoKnob; value: number; onChange: (v: number) => void; size?: number; ink?: string; look?: KnobLook }) {
  const help = paramHelp(knob.n);
  const body = knobBody({ knob, value, onChange, size, ink, look });
  return <Help text={help ? `${knob.n}: ${help}` : undefined}>{body}</Help>;
}

function knobBody({ knob, value, onChange, size, ink, look }: { knob: AmperoKnob; value: number; onChange: (v: number) => void; size?: number; ink?: string; look?: KnobLook }) {
  if (knob.t === 3)
    return (
      <div className="flex flex-col items-center gap-1 text-center" style={{ color: ink }}>
        <button type="button" role="switch" aria-checked={value >= 0.5} aria-label={knob.n} onClick={() => onChange(value >= 0.5 ? 0 : 1)} className={`flex h-4 w-8 items-center rounded-full p-0.5 transition ${value >= 0.5 ? "bg-led-on" : "bg-black/45"}`}>
          <span className={`size-3 rounded-full bg-white transition ${value >= 0.5 ? "translate-x-4" : ""}`} />
        </button>
        <span className="max-w-full truncate text-[10px] font-medium opacity-80">{knob.n}</span>
      </div>
    );
  if (knob.t === 2) {
    const options: number[] = [];
    for (let v = knob.min; v <= knob.max; v += knob.step || 1) options.push(v);
    return (
      <label className="flex flex-col items-center gap-1 text-center" style={{ color: ink }}>
        <select value={Math.round(value)} onChange={(e) => onChange(Number(e.target.value))} className="w-12 rounded-md border border-black/30 bg-black/45 px-0.5 py-0.5 text-center text-[11px] text-white">
          {options.map((v) => (
            <option key={v} value={v} className="bg-neutral-900">
              {v - knob.min + 1}
            </option>
          ))}
        </select>
        <span className="max-w-full truncate text-[10px] font-medium opacity-80">{knob.n}</span>
      </label>
    );
  }
  return <Dial look={look} label={knob.n} value={value} min={knob.min} max={knob.max} step={knob.step} def={knob.def} size={size} ink={ink} display={formatValue(value, knob.step)} onChange={onChange} />;
}
