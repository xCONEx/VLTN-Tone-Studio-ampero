// The pedal's global EQ. Each change is read back from the pedal.
import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { EQ_BANDS, EQ_RANGES, EQ_VOLUME, eqKind } from "@/ampero/lib/eq.mjs";
import { useAmpero } from "@/state/ampero";
import { EqGraph } from "./EqGraph";

export function GlobalEq() {
  const s = useAmpero(useShallow((st) => ({ ready: st.status === "ready", eq: st.eq, busy: st.globalsBusy, error: st.globalsError, load: st.loadEq, set: st.setEq })));
  const { ready, eq, load } = s;
  useEffect(() => {
    if (ready && !eq) void load();
  }, [ready, eq, load]);
  if (!eq) return <p className="text-xs text-silkscreen-3">{s.error ?? (ready ? "Reading the global EQ…" : "not connected")}</p>;
  const number = (index: number, label: string) => {
    const [min, max] = EQ_RANGES[eqKind(index)!];
    const shown = Math.round(eq.values[index] * 100) / 100;
    const commit = (el: HTMLInputElement) => {
      const v = Number(el.value);
      if (el.value !== "" && v >= min && v <= max && v !== shown) void s.set(index, v);
      else el.value = String(shown);
    };
    return <input key={shown} type="number" step="any" min={min} max={max} defaultValue={shown} disabled={s.busy} aria-label={label} onBlur={(e) => commit(e.target)} onKeyDown={(e) => e.key === "Enter" && commit(e.currentTarget)} className="w-24 rounded-md border bg-background/60 px-2 py-1 text-right" />;
  };
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={eq.on} disabled={s.busy} onChange={(e) => void s.set(-1, e.target.checked ? 1 : 0)} />
        Global EQ on
      </label>
      <EqGraph values={eq.values} on={eq.on} disabled={s.busy} set={s.set} />
      <p className="text-xs text-silkscreen-3">Drag a point to move a band. The curve is drawn by the app from the values, close to what the pedal does.</p>
      <table className="w-fit text-xs">
        <thead className="text-silkscreen-3">
          <tr><th className="pr-4 text-left font-normal">Band</th><th className="font-normal">On</th><th className="font-normal">Freq (Hz)</th><th className="font-normal">Q</th><th className="font-normal">Gain (dB)</th></tr>
        </thead>
        <tbody>
          {EQ_BANDS.map((b) => (
            <tr key={b.name}>
              <td className="pr-4">{b.name}</td>
              <td className="px-2 text-center"><input type="checkbox" aria-label={`${b.name} on`} checked={eq.values[b.on] >= 0.5} disabled={s.busy} onChange={(e) => void s.set(b.on, e.target.checked ? 1 : 0)} /></td>
              <td className="p-0.5">{number(b.freq, `${b.name} frequency`)}</td>
              <td className="p-0.5">{number(b.q, `${b.name} Q`)}</td>
              <td className="p-0.5">{b.gain === undefined ? null : number(b.gain, `${b.name} gain`)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <label className="flex items-center gap-2 text-xs">Volume {number(EQ_VOLUME, "EQ volume")}</label>
      {s.error && <p role="alert" className="text-xs text-led-warn">{s.error}</p>}
    </div>
  );
}
