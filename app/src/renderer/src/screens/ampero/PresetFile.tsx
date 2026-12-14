// A patch as a file: export the slot as a `.prst` (the editor's own format), or write a `.prst` into the slot.
import { useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { downloadPrst } from "@/ampero/backups";
import { decodePrst, presetName } from "@/ampero/lib/files.mjs";
import { useAliases } from "@/ampero/names";
import { useAmpero } from "@/state/ampero";

export function PresetFile({ slot }: { slot: number }) {
  const s = useAmpero(useShallow((st) => ({ name: st.names[slot]?.trim() ?? "", current: st.current, patch: st.patch, edited: st.edited, busy: st.scanning || st.saving || st.loading || st.swapping, readSlot: st.readSlot, importPreset: st.importPreset })));
  const file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const exportSlot = async () => {
    setError(null);
    // The patch the pedal is on is already here; any other has to be read, which makes the pedal step to it and back.
    const dump = slot === s.current && !s.edited ? s.patch?.raw : await s.readSlot(slot);
    if (!dump) return;
    try {
      downloadPrst(slot, s.name, dump, useAliases.getState().all);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const importFile = async (f: File) => {
    setError(null);
    try {
      const preset = decodePrst(new Uint8Array(await f.arrayBuffer()));
      const ok = confirm(`Write "${presetName(preset)}" into slot ${slot + 1}, over "${s.name}"?\n\nExperimental: not yet tested on this pedal. A copy of the slot is kept in Device › Backups.`);
      if (ok) await s.importPreset(slot, preset);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const button = "flex-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs enabled:hover:bg-white/20 disabled:opacity-40";
  return (
    <section aria-label="Preset file" className="glass-float flex flex-col gap-2 rounded-xl p-3">
      <h3 className="text-xs font-semibold text-silkscreen-2">Preset file (.prst)</h3>
      <div className="flex gap-1">
        <button type="button" disabled={s.busy || s.edited} onClick={() => void exportSlot()} className={button}>Export</button>
        <button type="button" disabled={s.busy || s.edited} onClick={() => file.current?.click()} className={button}>Import here</button>
        <input ref={file} type="file" accept=".prst" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importFile(f); }} />
      </div>
      {s.edited && <p className="text-xs text-silkscreen-3">Save or discard your changes first.</p>}
      {error && <p role="alert" className="text-xs text-led-warn">{error}</p>}
    </section>
  );
}
