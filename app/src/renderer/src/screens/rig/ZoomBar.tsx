import { MinusIcon, PlusIcon } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { useBoardZoom, ZOOM_MAX, ZOOM_MIN, ZOOM_STEP } from "./zoom";

const BTN = "grid size-7 place-items-center rounded-full text-silkscreen-2 transition-colors enabled:hover:bg-white/12 enabled:hover:text-silkscreen disabled:opacity-35";

/** Map-style zoom bar beside the pedal board: + on top, a vertical slider, − below; the percentage resets to 100%. */
export function ZoomBar({ className, own }: { className?: string; own?: { zoom: number; setZoom(z: number): void; min: number; max: number; step: number; start: number } }) {
  const boardZoom = useBoardZoom((s) => s.zoom);
  const setBoardZoom = useBoardZoom((s) => s.setZoom);
  const zoom = own ? own.zoom : boardZoom;
  const setZoom = own ? own.setZoom : setBoardZoom;
  const lo = own ? own.min : ZOOM_MIN;
  const hi = own ? own.max : ZOOM_MAX;
  const step = own ? own.step : ZOOM_STEP;
  const home = own ? own.start : 1;
  return (
    <div
      role="group"
      aria-label="Zoom the board"
      className={cn("flex w-10 flex-col items-center gap-1 rounded-2xl bg-[rgb(10_10_12/0.72)] py-1.5 shadow-[inset_0_0_0_1px_var(--glass-edge),0_8px_22px_rgb(0_0_0/0.4)]", className)}
    >
      <button type="button" className={BTN} aria-label="Zoom in" disabled={zoom >= hi} onClick={() => setZoom(zoom + step)}>
        <PlusIcon className="size-4" aria-hidden />
      </button>
      <Slider
        orientation="vertical"
        aria-label="Board zoom"
        min={lo}
        max={hi}
        step={0.05}
        value={[zoom]}
        onValueChange={([v]) => setZoom(v)}
        className="data-[orientation=vertical]:h-24 data-[orientation=vertical]:min-h-0"
      />
      <button type="button" className={BTN} aria-label="Zoom out" disabled={zoom <= lo} onClick={() => setZoom(zoom - step)}>
        <MinusIcon className="size-4" aria-hidden />
      </button>
      <button type="button" title="Reset zoom" aria-label={`Reset zoom to ${Math.round(home * 100)}%`} disabled={zoom === home} onClick={() => setZoom(home)} className="text-[10px] font-semibold text-silkscreen-3 tabular-nums enabled:hover:text-silkscreen">
        {Math.round(zoom * 100)}%
      </button>
    </div>
  );
}
