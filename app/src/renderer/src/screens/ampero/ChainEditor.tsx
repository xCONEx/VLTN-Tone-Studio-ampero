// The whole chain in a row, to put in another order by dragging (or with the arrows). The order is written to the stored patch in one go,
// with the editor's import command: a copy of the patch is kept first and the slot is read back.
import { useState } from "react";
import { modelByCode } from "@/ampero/catalog";
import { MODULE_NAMES } from "@/ampero/chain";
import { presetOfDump, presetProblem } from "@/ampero/lib/files.mjs";
import * as patch from "@/ampero/lib/patch.mjs";
import { displayName, useAliases } from "@/ampero/names";
import { useAmpero } from "@/state/ampero";
import { MiniPedal } from "./MiniPedal";

export function ChainEditor({ onClose }: { onClose: () => void }) {
  const slot = useAmpero((s) => s.current)!;
  const current = useAmpero((s) => s.patch)!;
  const scene = useAmpero((s) => s.scene);
  const edited = useAmpero((s) => s.edited);
  const busy = useAmpero((s) => s.scanning || s.saving || s.loading || s.swapping || s.sceneLocked);
  const importPreset = useAmpero((s) => s.importPreset);
  const aliases = useAliases((s) => s.all);
  const stored = current.raw ? presetOfDump(current.raw) : null;
  const [draft, setDraft] = useState(stored);
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const problem = !draft ? "This patch was not read in full." : presetProblem(draft);
  const blocks = draft && !problem ? patch.chainBlocks(draft).filter((b) => b.module !== patch.NONE) : [];
  const changed = !!draft && !!stored && draft.some((v, i) => v !== stored[i]);

  const move = (from: number, to: number) => {
    if (!draft || from === to) return;
    setDraft(patch.moveBlock(draft, from, to));
    setNote(null);
  };
  const write = async () => {
    if (!draft) return;
    if (!confirm(`Write the new order to slot ${slot + 1}?\n\nFootswitch, quick knob and expression assignments stay on the position, not on the pedal you moved. A copy of the patch is kept in Device › Backups.`)) return;
    if (await importPreset(slot, draft)) onClose();
    else setNote(useAmpero.getState().notice?.text ?? "Nothing was written.");
  };

  return (
    <div role="dialog" aria-label="Edit the chain" className="flex min-h-0 flex-1 flex-col gap-4 p-4">
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="text-base font-medium">Edit the chain</h2>
        <span className="text-xs text-silkscreen-3">Drag a pedal to another place. The signal runs from left to right.</span>
        <span className="flex-1" />
        <button type="button" onClick={onClose} className="rounded-md px-3 py-1.5 text-silkscreen-2 hover:text-silkscreen">
          Cancel
        </button>
        <button type="button" disabled={!changed || busy || edited} onClick={() => void write()} className="rounded-md bg-white px-4 py-1.5 font-medium text-black disabled:opacity-40">
          Save order to the pedal
        </button>
      </header>
      {problem ? (
        <p className="text-led-warn">{problem}</p>
      ) : edited ? (
        <p className="text-silkscreen-2">Save or discard the changes made on the board first.</p>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto">
          <ol aria-label="Chain order" className="flex flex-wrap items-stretch gap-2">
            {blocks.map((b, i) => {
              const model = modelByCode(b.code);
              const name = displayName(b.code, model, aliases);
              return (
                <li
                  key={b.slot}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", String(b.pos));
                    setDragged(b.pos);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setOver(b.pos);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragged !== null) move(dragged, b.pos);
                    setDragged(null);
                    setOver(null);
                  }}
                  onDragEnd={() => {
                    setDragged(null);
                    setOver(null);
                  }}
                  className={`flex w-28 cursor-grab flex-col items-center gap-1.5 rounded-xl bg-white/5 px-2 py-3 text-center active:cursor-grabbing ${dragged === b.pos ? "opacity-40" : ""} ${over === b.pos && dragged !== b.pos ? "shadow-[inset_0_0_0_2px_var(--accent-stage)]" : "shadow-[inset_0_0_0_1px_var(--seam)]"}`}
                >
                  <span className="text-[10px] tracking-[0.14em] text-silkscreen-3 uppercase">
                    {i + 1} · {MODULE_NAMES[b.module]}
                  </span>
                  <MiniPedal model={model} module={b.module} on={current.onoff[scene]?.[b.slot] === 1} scale={1.6} />
                  <span className="line-clamp-2 text-xs font-medium">{name}</span>
                  <span className="mt-auto flex gap-1">
                    <button type="button" aria-label={`Move ${name} left`} disabled={i === 0} onClick={() => move(b.pos, blocks[i - 1]!.pos)} className="rounded bg-white/8 px-2 py-0.5 text-xs enabled:hover:bg-white/15 disabled:opacity-30">
                      ‹
                    </button>
                    <button type="button" aria-label={`Move ${name} right`} disabled={i === blocks.length - 1} onClick={() => move(b.pos, blocks[i + 1]!.pos)} className="rounded bg-white/8 px-2 py-0.5 text-xs enabled:hover:bg-white/15 disabled:opacity-30">
                      ›
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {note && (
        <p role="alert" className="text-xs text-led-warn">
          {note}
        </p>
      )}
    </div>
  );
}
