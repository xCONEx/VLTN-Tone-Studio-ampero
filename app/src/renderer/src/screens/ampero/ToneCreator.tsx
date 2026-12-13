// The tone creator: pick a recipe and an empty slot, and the app builds a patch with three scenes there.
import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { RECIPES, SCENE_NAMES } from "@/ampero/tones";
import { useAmpero } from "@/state/ampero";

const label = (slot: number) => String(slot + 1).padStart(3, "0");

export function ToneCreator({ onClose }: { onClose: () => void }) {
  const s = useAmpero(useShallow((st) => ({ names: st.names, edited: st.edited, busy: st.scanning || st.saving || st.loading || st.swapping || st.sceneLocked, organizing: st.organizing, notice: st.notice, createTone: st.createTone })));
  const [picked, setPicked] = useState(RECIPES[0]!.id);
  const empty = s.names.map((n, i) => ({ n: n.trim(), i })).filter(({ n }) => n === "Empty");
  const [chosen, setChosen] = useState<number | null>(null);
  const slot = chosen !== null && s.names[chosen]?.trim() === "Empty" ? chosen : (empty[0]?.i ?? null);
  const recipe = RECIPES.find((r) => r.id === picked)!;

  return (
    <div role="dialog" aria-label="Create a tone" className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4">
      <header className="flex items-center gap-3">
        <h2 className="text-base font-medium">Create a tone</h2>
        <span className="text-xs text-silkscreen-3">A patch with three scenes, with footswitches 1, 2 and 3 on them. It goes to an empty slot: nothing of yours is written over.</span>
        <span className="flex-1" />
        <button type="button" onClick={onClose} className="rounded-md px-3 py-1.5 text-silkscreen-2 hover:text-silkscreen">
          Close
        </button>
      </header>
      <div className="grid grid-cols-3 gap-3" role="group" aria-label="Recipe">
        {RECIPES.map((r) => (
          <button key={r.id} type="button" aria-pressed={picked === r.id} onClick={() => setPicked(r.id)} className={`flex flex-col gap-2 rounded-xl p-4 text-left ${picked === r.id ? "bg-white/12 shadow-[inset_0_0_0_2px_var(--accent-stage)]" : "bg-white/5 shadow-[inset_0_0_0_1px_var(--seam)] hover:bg-white/8"}`}>
            <span className="text-lg font-semibold">{r.title}</span>
            <span className="text-xs text-silkscreen-3">{r.about}</span>
            <span className="flex gap-1">
              {SCENE_NAMES.map((n) => (
                <span key={n} className="rounded-pill bg-white/10 px-2 py-0.5 text-[10px] tracking-wide text-silkscreen-2">{n}</span>
              ))}
            </span>
            <span className="text-[11px] text-silkscreen-4">{r.blocks.map((b) => b.model).join(" · ")}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-silkscreen-2">
          Into the empty slot
          <select aria-label="Empty slot" value={slot ?? ""} onChange={(e) => setChosen(Number(e.target.value))} className="rounded-pill border bg-background/60 px-3 py-1.5">
            {empty.map(({ i }) => (
              <option key={i} value={i} className="bg-neutral-900">{label(i)}</option>
            ))}
          </select>
        </label>
        <button type="button" disabled={slot === null || s.edited || s.busy} onClick={() => slot !== null && void s.createTone(recipe, slot)} className="rounded-pill bg-white px-5 py-2 font-semibold text-black disabled:opacity-40">
          Create {recipe.title}
        </button>
        {s.edited && <span className="text-xs text-led-warn">Save or discard your changes first.</span>}
        {!empty.length && <span className="text-xs text-led-warn">There is no empty slot on the pedal.</span>}
      </div>
      {s.organizing ? (
        <p role="status" className="text-sm">{s.organizing} It takes about half a minute. Do not unplug the pedal.</p>
      ) : (
        s.notice && <p role="status" className={`text-xs ${s.notice.ok ? "text-silkscreen-2" : "text-led-warn"}`}>{s.notice.text}</p>
      )}
    </div>
  );
}
