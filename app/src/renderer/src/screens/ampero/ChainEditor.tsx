// The whole chain in a row, to put in another order by dragging (or with the arrows). The pedal follows at once, on its edit buffer:
// Save keeps it, Discard takes it back, as with any other change on the board.
import { useState } from "react";
import { modelByCode } from "@/ampero/catalog";
import { chainOf, MODULE_NAMES } from "@/ampero/chain";
import { displayName, useAliases } from "@/ampero/names";
import { useAmpero } from "@/state/ampero";
import { MiniPedal } from "./MiniPedal";

export function ChainEditor({ onClose }: { onClose: () => void }) {
  const current = useAmpero((s) => s.patch)!;
  const scene = useAmpero((s) => s.scene);
  const locked = useAmpero((s) => s.loading || s.saving || s.swapping || s.scanning || s.sceneLocked);
  const setOrder = useAmpero((s) => s.setOrder);
  const aliases = useAliases((s) => s.all);
  const [first] = useState(current.order);
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  const blocks = chainOf(current);
  const changed = first.some((sid, i) => sid !== current.order[i]);
  /** Take the block at screen position `from` to position `to` */
  const move = (from: number, to: number) => {
    if (locked || from === to) return;
    const order = [...current.order];
    const [sid] = order.splice(from, 1);
    order.splice(to, 0, sid!);
    setOrder(order);
  };

  return (
    <div role="dialog" aria-label="Edit the chain" className="flex min-h-0 flex-1 flex-col gap-4 p-4">
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="text-base font-medium">Edit the chain</h2>
        <span className="text-xs text-silkscreen-3">Drag a pedal to another place: the pedal follows at once. Press Save to keep it.</span>
        <span className="flex-1" />
        <button type="button" disabled={!changed || locked} onClick={() => setOrder([...first])} className="rounded-md px-3 py-1.5 text-silkscreen-2 enabled:hover:text-silkscreen disabled:opacity-40">
          Undo
        </button>
        <button type="button" onClick={onClose} className="rounded-md bg-white px-4 py-1.5 font-medium text-black">
          Done
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-auto">
        <ol aria-label="Chain order" className="flex flex-wrap items-stretch gap-2">
          {blocks.map((b, i) => {
            const model = modelByCode(b.code);
            const name = displayName(b.code, model, aliases);
            return (
              <li
                key={b.sid}
                draggable={!locked}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", String(b.position));
                  setDragged(b.position);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(b.position);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragged !== null) move(dragged, b.position);
                  setDragged(null);
                  setOver(null);
                }}
                onDragEnd={() => {
                  setDragged(null);
                  setOver(null);
                }}
                className={`flex w-28 cursor-grab flex-col items-center gap-1.5 rounded-xl bg-white/5 px-2 py-3 text-center active:cursor-grabbing ${dragged === b.position ? "opacity-40" : ""} ${over === b.position && dragged !== b.position ? "shadow-[inset_0_0_0_2px_var(--accent-stage)]" : "shadow-[inset_0_0_0_1px_var(--seam)]"}`}
              >
                <span className="text-[10px] tracking-[0.14em] text-silkscreen-3 uppercase">
                  {i + 1} · {MODULE_NAMES[b.module]}
                </span>
                <MiniPedal model={model} module={b.module} on={current.onoff[scene]?.[b.sid] === 1} scale={1.6} />
                <span className="line-clamp-2 text-xs font-medium">{name}</span>
                <span className="mt-auto flex gap-1">
                  <button type="button" aria-label={`Move ${name} left`} disabled={i === 0 || locked} onClick={() => move(b.position, blocks[i - 1]!.position)} className="rounded bg-white/8 px-2 py-0.5 text-xs enabled:hover:bg-white/15 disabled:opacity-30">
                    ‹
                  </button>
                  <button type="button" aria-label={`Move ${name} right`} disabled={i === blocks.length - 1 || locked} onClick={() => move(b.position, blocks[i + 1]!.position)} className="rounded bg-white/8 px-2 py-0.5 text-xs enabled:hover:bg-white/15 disabled:opacity-30">
                    ›
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <p className="text-xs text-silkscreen-3">Footswitch, quick knob and expression assignments stay on the position, not on the pedal you moved.</p>
    </div>
  );
}
