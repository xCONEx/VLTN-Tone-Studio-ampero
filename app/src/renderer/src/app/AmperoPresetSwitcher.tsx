import { ChevronLeft, ChevronRight } from "lucide-react";
import { useAmpero } from "@/state/ampero";

/** ‹ 17 TGT DUMBLE ATT › : step or pick the patch on the Ampero. Unsaved changes ask first (see UnsavedDialog). */
export function AmperoPresetSwitcher() {
  const names = useAmpero((s) => s.names);
  const current = useAmpero((s) => s.current);
  const status = useAmpero((s) => s.status);
  const edited = useAmpero((s) => s.edited);
  const select = useAmpero((s) => s.select);
  const step = useAmpero((s) => s.step);
  const busy = useAmpero((s) => s.scanning || s.saving);
  const ready = status === "ready" && current !== null && !busy;
  return (
    <div role="group" aria-label="Preset" className="no-drag glass-float flex h-8 shrink-0 items-stretch rounded-pill text-[13px] shadow-[var(--glass-shine),0_0_0_1px_var(--glass-edge),0_4px_16px_rgb(0_0_0/0.3)]">
      <button type="button" aria-label="Previous preset" disabled={!ready} onClick={() => void step(-1)} className="grid w-8 place-items-center rounded-pill text-silkscreen-3 hover:text-silkscreen disabled:opacity-40">
        <ChevronLeft className="size-4" aria-hidden />
      </button>
      <select
        aria-label="Choose a preset"
        disabled={!ready}
        value={current ?? ""}
        onChange={(e) => void select(Number(e.target.value))}
        className="w-[15.5rem] cursor-pointer appearance-none truncate bg-transparent px-2 text-center text-silkscreen outline-none disabled:opacity-60"
      >
        {!ready && <option value="">No preset loaded</option>}
        {names.map((n, i) => (
          <option key={i} value={i} className="bg-neutral-900">
            {String(i + 1).padStart(3, "0")} {n.trim() || "(no name)"}
            {i === current && edited ? " •" : ""}
          </option>
        ))}
      </select>
      <button type="button" aria-label="Next preset" disabled={!ready} onClick={() => void step(1)} className="grid w-8 place-items-center rounded-pill text-silkscreen-3 hover:text-silkscreen disabled:opacity-40">
        <ChevronRight className="size-4" aria-hidden />
      </button>
    </div>
  );
}
