import { Cable } from "lucide-react";
import { cn } from "@/lib/utils";
import { host } from "@/host";
import { PresetSwitcher } from "./PresetSwitcher";
import { DeviceChip } from "./DeviceChip";
import { AmperoPresetSwitcher } from "./AmperoPresetSwitcher";
import { usePedalMode, VALETON_ENABLED } from "@/state/pedal-mode";
import { SearchButton } from "./SearchButton";

/**
 * 52px drag region: brand, preset switcher, search, device chip. Controls sit in
 * floating glass capsules. macOS reserves the traffic lights on the left; Windows/Linux reserve the
 * native window controls (titleBarOverlay) on the right.
 */
export function TitleBar({ className }: { className?: string }) {
  const native = host.kind === "electron";
  const mac = host.platform === "darwin";
  const mode = usePedalMode((m) => m.mode);
  const setMode = usePedalMode((m) => m.setMode);
  return (
    <header
      className={cn(
        // Three columns, the outer two equal: the preset switcher sits in the middle of the window, whatever the sides hold.
        "drag-region grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 pl-[22px] select-none",
        native && mac && "pl-[92px]",
        className,
      )}
      // Windows/Linux: keep clear of the native window controls (Window Controls Overlay area); 16px elsewhere.
      style={{ paddingRight: "calc(100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw) + 16px)" }}
    >
      <div className="flex min-w-0 items-center gap-[9px]">
        <span className="grid size-[22px] place-items-center text-silkscreen" aria-hidden>
          <Cable className="size-3.5" strokeWidth={2.25} />
        </span>
        <b className="truncate whitespace-nowrap text-[15px] font-semibold tracking-[-0.01em] max-[900px]:hidden">HTN Tone Studio</b>
      </div>
      {mode === "ampero" ? <AmperoPresetSwitcher /> : <PresetSwitcher />}
      <div className="no-drag flex items-center justify-self-end gap-3">
        {VALETON_ENABLED && <button type="button" onClick={() => setMode(mode === "ampero" ? "valeton" : "ampero")} title="Switch between Hotone Ampero and Valeton pedals" aria-label={`Pedal family: ${mode === "ampero" ? "Hotone Ampero" : "Valeton"}. Switch.`} className="glass-float h-8 rounded-pill px-3 text-xs text-silkscreen-2 hover:text-silkscreen">
          {mode === "ampero" ? "Ampero" : "Valeton"} ⇄
        </button>}
        <SearchButton />
        <DeviceChip />
      </div>
    </header>
  );
}
