// A setlist as a file for a MIDI foot controller: a Chocolate Studio project for the M-VAVE Chocolate Plus, or a plain MIDI map to set up any
// controller by hand. Nothing is sent to a controller from here.
import { useState } from "react";
import { downloadBlob } from "@/ampero/backups";
import { CHOCOLATE_MAX, chocolateProject, midiMapText, type SetlistPatch } from "@/ampero/controllers";

const safe = (name: string) => name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").trim() || "setlist";

export function ControllerExport({ name, patches }: { name: string; patches: SetlistPatch[] }) {
  const [channel, setChannel] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const save = (kind: "chocolate" | "map") => {
    setError(null);
    try {
      if (kind === "chocolate") downloadBlob(`${safe(name)}-chocolate-studio.json`, new Blob([JSON.stringify(chocolateProject(name, patches, channel), null, 2)], { type: "application/json" }));
      else downloadBlob(`${safe(name)}-midi-map.txt`, new Blob([midiMapText(name, patches, channel)], { type: "text/plain" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const button = "rounded-md bg-white/10 px-3 py-1.5 text-xs enabled:hover:bg-white/20 disabled:opacity-40";
  return (
    <section aria-label="For a MIDI controller" className="mt-3 flex flex-col gap-2 border-t border-white/10 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-xs font-semibold text-silkscreen-2">For a MIDI controller</h3>
        <label className="flex items-center gap-1 text-xs text-silkscreen-3">
          Ampero channel
          <select value={channel} onChange={(e) => setChannel(Number(e.target.value))} aria-label="Ampero MIDI channel" className="rounded-md border bg-background/60 px-1 py-0.5">
            {Array.from({ length: 16 }, (_, i) => <option key={i} value={i + 1} className="bg-neutral-900">{i + 1}</option>)}
          </select>
        </label>
        <span className="flex-1" />
        <button type="button" disabled={!patches.length || patches.length > CHOCOLATE_MAX} onClick={() => save("chocolate")} className={button} title={patches.length > CHOCOLATE_MAX ? `A Chocolate Plus holds ${CHOCOLATE_MAX} switches` : undefined}>Chocolate Studio project</button>
        <button type="button" disabled={!patches.length} onClick={() => save("map")} className={button}>MIDI map (any controller)</button>
      </div>
      <p className="text-xs text-silkscreen-3">Each switch selects one patch with Bank Select and Program Change. Open the project in Chocolate Studio (Project & files), review it and save it to the controller. Use the channel set on the Ampero (Omni works with any). Not yet tried on a controller.</p>
      {error && <p role="alert" className="text-xs text-led-warn">{error}</p>}
    </section>
  );
}
