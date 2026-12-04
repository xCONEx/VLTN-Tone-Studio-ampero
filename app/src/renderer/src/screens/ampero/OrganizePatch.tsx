// Rename, copy, move or swap the patch picked in the Library. Experimental until it has been run on a real pedal.
import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { isEmptyName, NAME_MAX, nameProblem, type PatchOp } from "@/ampero/organize";
import { useAmpero } from "@/state/ampero";

type Kind = PatchOp["kind"];
const KINDS: { id: Kind; label: string }[] = [
  { id: "rename", label: "Rename" },
  { id: "copy", label: "Copy" },
  { id: "move", label: "Move" },
  { id: "swap", label: "Swap" },
];

const label = (slot: number) => String(slot + 1).padStart(3, "0");

export function OrganizePatch({ slot }: { slot: number }) {
  const s = useAmpero(useShallow((st) => ({ names: st.names, edited: st.edited, busy: st.scanning || st.saving || st.loading, organizing: st.organizing, notice: st.notice, organize: st.organize })));
  const [kind, setKind] = useState<Kind | null>(null);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const current = s.names[slot]?.trim() ?? "";
  const empty = isEmptyName(current);
  const targets = s.names.map((n, i) => ({ n: n.trim(), i })).filter(({ n, i }) => i !== slot && (kind === "swap" ? !isEmptyName(n) : isEmptyName(n)));
  const problem = kind === "rename" ? nameProblem(name) : target === "" ? "Pick a slot." : null;

  const start = (next: Kind) => {
    setKind(next);
    setName(current);
    setTarget("");
  };
  const run = () => {
    if (!kind || problem) return;
    const to = Number(target);
    setKind(null);
    void s.organize(kind === "rename" ? { kind, slot, name } : kind === "swap" ? { kind, a: slot, b: to } : { kind, from: slot, to });
  };

  return (
    <section aria-label="Organise" className="glass-float flex flex-col gap-2 rounded-xl p-3">
      <h3 className="text-xs font-semibold text-silkscreen-2">Organise <span className="ml-1 text-led-warn">experimental</span></h3>
      {s.organizing ? (
        <p role="status">{s.organizing} Do not unplug the pedal.</p>
      ) : (
        <div className="flex gap-1">
          {KINDS.map((k) => (
            <button key={k.id} type="button" aria-pressed={kind === k.id} disabled={empty || s.edited || s.busy} onClick={() => start(k.id)} className={`rounded-pill px-2.5 py-1 text-xs disabled:opacity-40 ${kind === k.id ? "bg-white text-black" : "bg-white/10 hover:bg-white/20"}`}>
              {k.label}
            </button>
          ))}
        </div>
      )}
      {s.edited && <p className="text-xs text-silkscreen-3">Save or discard your changes first.</p>}
      {kind && !empty && !s.organizing && (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); run(); }}>
          {kind === "rename" ? (
            <input value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} aria-label="New name" className="rounded-pill border bg-background/60 px-3 py-1.5" />
          ) : (
            <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Target slot" className="rounded-pill border bg-background/60 px-3 py-1.5">
              <option value="">{kind === "swap" ? "Swap with…" : "Into the empty slot…"}</option>
              {targets.map(({ n, i }) => (
                <option key={i} value={i} className="bg-neutral-900">{label(i)} {n}</option>
              ))}
            </select>
          )}
          <p className="text-xs text-silkscreen-3">Writes to the pedal and is not yet tested on a real unit. Back up every patch first (Device › Backups): restoring is experimental too. The pedal changes patch while it works.</p>
          {kind === "rename" && problem && <p className="text-xs text-led-warn">{problem}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setKind(null)} className="rounded-pill px-3 py-1 text-silkscreen-2">Cancel</button>
            <button type="submit" disabled={!!problem || s.busy} className="rounded-pill bg-white px-3 py-1 font-semibold text-black disabled:opacity-40">Write to the pedal</button>
          </div>
        </form>
      )}
      {s.notice && !s.organizing && <p role="status" className={`text-xs ${s.notice.ok ? "text-silkscreen-2" : "text-led-warn"}`}>{s.notice.text}</p>}
    </section>
  );
}
