import { useState } from "react";
import { amperoDrift, useAmperoSetlists } from "@/state/ampero-setlists";
import { useAmpero } from "@/state/ampero";
import { indexOfSlot } from "@/screens/setlist/setlist";
import { ControllerExport } from "./ControllerExport";
import { PhoneRemote } from "./PhoneRemote";

const label = (slot: number) => String(slot + 1).padStart(3, "0");

/** Setlists for the Ampero: patches in the order you play them, then step through them in Stage mode. */
export function AmperoSetlist() {
  const lists = useAmperoSetlists((s) => s.setlists);
  const currentId = useAmperoSetlists((s) => s.currentId);
  const store = useAmperoSetlists.getState();
  const names = useAmpero((s) => s.names);
  const current = useAmpero((s) => s.current);
  const ready = useAmpero((s) => s.status === "ready");
  const select = useAmpero((s) => s.select);
  const [draft, setDraft] = useState("");
  const list = lists.find((l) => l.id === currentId) ?? null;
  const playing = list ? indexOfSlot(list.items, ready ? current : null) : -1;
  const used = names.map((n, slot) => ({ n: n.trim(), slot })).filter(({ n }) => n !== "Empty");

  return (
    <main className="flex h-full min-h-0 flex-col gap-3 px-7 pb-4 text-sm" data-testid="ampero-setlist">
      <header className="flex items-baseline gap-4">
        <h1 className="text-[28px] leading-tight font-medium">Setlist</h1>
        <span className="text-xs text-silkscreen-3">Patches in the order you play them, then step through them in Stage mode.</span>
      </header>
      <PhoneRemote />
      <div className="grid min-h-0 flex-1 grid-cols-[16rem_minmax(0,1fr)] gap-4">
        <aside className="flex min-h-0 flex-col gap-2" aria-label="Setlists">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              store.create(draft);
              setDraft("");
            }}
          >
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="New setlist" aria-label="New setlist name" className="min-w-0 flex-1 rounded-pill border bg-background/60 px-3 py-1.5" />
            <button type="submit" className="rounded-pill bg-white px-3 py-1.5 font-semibold text-black">Add</button>
          </form>
          <ul className="min-h-0 flex-1 overflow-auto">
            {lists.map((l) => (
              <li key={l.id}>
                <button type="button" onClick={() => store.select(l.id)} className={`flex w-full justify-between rounded-lg px-3 py-2 text-left hover:bg-white/5 ${l.id === currentId ? "bg-white/10 font-semibold" : ""}`}>
                  <span className="truncate">{l.name}</span>
                  <span className="text-silkscreen-3">{l.items.length}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="glass-float flex min-h-0 flex-col rounded-2xl p-4" aria-label="Setlist patches">
          {!list ? (
            <div className="m-auto max-w-sm text-center">
              <h2 className="text-xl font-semibold">No setlists for the Ampero yet</h2>
              <p className="mt-2 text-silkscreen-3">Make one for a gig, add the patches you need in the order you play them, then step through them in Stage mode.</p>
            </div>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <input key={list.id} defaultValue={list.name} aria-label="Setlist name" onBlur={(e) => store.rename(list.id, e.target.value)} className="min-w-0 flex-1 rounded-lg bg-transparent px-1 text-xl font-semibold outline-none focus:bg-white/5" />
                <select aria-label="Add a patch" disabled={!ready} value="" onChange={(e) => { const slot = Number(e.target.value); if (e.target.value !== "") store.addItem(list.id, slot, names[slot].trim()); }} className="rounded-pill border bg-background/60 px-3 py-1.5">
                  <option value="">{ready ? "Add a patch…" : "Connect the Ampero to add patches"}</option>
                  {used.map(({ n, slot }) => (
                    <option key={slot} value={slot} className="bg-neutral-900">{label(slot)} {n}</option>
                  ))}
                </select>
                <button type="button" disabled={!list.items.length} onClick={() => store.setStage(true)} className="rounded-pill bg-white px-4 py-1.5 font-semibold text-black disabled:opacity-40">Stage mode</button>
                <button type="button" onClick={() => { if (confirm(`Delete the setlist "${list.name}"?`)) store.remove(list.id); }} className="rounded-pill px-3 py-1.5 text-silkscreen-3 hover:text-silkscreen">Delete</button>
              </div>
              {list.items.length === 0 ? (
                <p className="m-auto text-silkscreen-3">Empty. Add a patch above.</p>
              ) : (
                <ol className="min-h-0 flex-1 overflow-auto">
                  {list.items.map((item, i) => {
                    const d = amperoDrift(item, names);
                    return (
                      <li key={item.id} className={`grid grid-cols-[2rem_3.5rem_minmax(0,14rem)_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-2 ${i === playing ? "bg-white/10" : ""}`}>
                        <span className="text-silkscreen-3 tabular-nums">{i + 1}</span>
                        <span className="tabular-nums text-silkscreen-3">{label(item.slot)}</span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{item.name}</span>
                          {d.kind === "renamed" && (
                            <span className="block truncate text-xs text-led-warn">
                              Slot now holds "{d.now}".{" "}
                              <button type="button" className="underline" onClick={() => store.relink(list.id, item.id, { slot: item.slot, name: d.now })}>Use it</button>
                            </span>
                          )}
                          {d.kind === "moved" && (
                            <span className="block truncate text-xs text-led-warn">
                              Moved to slot {label(d.slot)}.{" "}
                              <button type="button" className="underline" onClick={() => store.relink(list.id, item.id, { slot: d.slot, name: item.name })}>Follow it</button>
                            </span>
                          )}
                        </span>
                        <input defaultValue={item.note} placeholder="Note" aria-label={`Note for ${item.name}`} onBlur={(e) => store.setNote(list.id, item.id, e.target.value)} className="min-w-0 rounded-lg bg-transparent px-2 py-1 text-silkscreen-2 outline-none focus:bg-white/5" />
                        <span className="flex gap-1">
                          <button type="button" disabled={!ready} onClick={() => void select(item.slot)} className="rounded-pill bg-white/10 px-3 py-1 hover:bg-white/20 disabled:opacity-40">Play</button>
                          <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => store.moveItem(list.id, i, i - 1)} className="rounded-pill px-2 py-1 text-silkscreen-3 enabled:hover:text-silkscreen disabled:opacity-30">↑</button>
                          <button type="button" aria-label="Move down" disabled={i === list.items.length - 1} onClick={() => store.moveItem(list.id, i, i + 1)} className="rounded-pill px-2 py-1 text-silkscreen-3 enabled:hover:text-silkscreen disabled:opacity-30">↓</button>
                          <button type="button" aria-label={`Remove ${item.name}`} onClick={() => store.removeItem(list.id, item.id)} className="rounded-pill px-2 py-1 text-silkscreen-3 hover:text-silkscreen">✕</button>
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}
              <ControllerExport name={list.name} patches={list.items.map((i) => ({ slot: i.slot, name: i.name }))} />
            </>
          )}
        </section>
      </div>
    </main>
  );
}
