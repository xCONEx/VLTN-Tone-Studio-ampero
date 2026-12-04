// Move a User IR, NAM model or Sound Clone: find every patch that uses it and point them all at another slot, sending the original file
// there first when the slot is still free. The old slot is left as it is: the app does not delete files.
import { useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useAliases } from "@/ampero/names";
import { KINDS, kindOf, refLabel, type RefKind } from "@/ampero/pack";
import { readUpload, type Upload } from "@/ampero/transfer";
import { useAmpero, type RefHit } from "@/state/ampero";

export function ReplaceFile() {
  const s = useAmpero(useShallow((st) => ({ ready: st.status === "ready", edited: st.edited, busy: st.scanning || st.saving || st.loading || st.swapping, organizing: st.organizing, notice: st.notice, find: st.findRef, replace: st.replaceRef })));
  const device = useAliases((a) => a.device);
  const names = useAliases((a) => a.all);
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<RefKind>("ir");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [file, setFile] = useState<Upload | null>(null);
  const [hits, setHits] = useState<RefHit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [used, setUsed] = useState(false);
  const { base, slots } = KINDS[kind];
  const codes = Array.from({ length: slots }, (_, i) => base + i);
  const loaded = (c: number) => kind === "clone" || !!device[String(c)];
  const label = (c: number) => `${refLabel(c)}${names[String(c)] ? `: ${names[String(c)]}` : ""}`;
  const target = to === "" ? null : Number(to);
  const needsFile = target !== null && !loaded(target);
  const reset = () => { setHits(null); setError(null); };

  const find = async () => {
    reset();
    setUsed(true);
    setHits(await s.find(Number(from)));
  };
  const apply = async () => {
    if (!hits || target === null || (needsFile && !file)) return;
    if (!confirm(`${needsFile ? `Send the file to ${refLabel(target)} and point` : "Point"} ${hits.length} patch(es) from ${refLabel(Number(from))} to ${refLabel(target)}?\n\nExperimental: not yet tested on this pedal. Each patch is copied to the backups first. Do not unplug the pedal.`)) return;
    setUsed(true);
    const done = await s.replace(Number(from), target, hits, needsFile ? file : null);
    if (done) setHits(null);
  };
  const field = "rounded-md border bg-background/60 px-2 py-1";

  return (
    <section aria-label="Move IR or NAM" className="glass-float flex flex-col gap-3 rounded-2xl p-5">
      <div className="flex items-center gap-3">
        <h2 className="text-lg font-semibold">Move an IR or NAM and relink the patches</h2>
        <span className="text-xs text-led-warn">experimental</span>
      </div>
      <p className="text-xs text-silkscreen-3">Every patch using the slot is pointed at the new one, with nothing else changed. A free slot needs the original .wav or .nam, because the pedal cannot give a file back. The old slot keeps its file.</p>
      <div className="flex flex-wrap items-center gap-2">
        <select value={kind} onChange={(e) => { setKind(e.target.value as RefKind); setFrom(""); setTo(""); setFile(null); reset(); }} aria-label="Kind of file" className={field}>
          {(Object.keys(KINDS) as RefKind[]).map((k) => <option key={k} value={k} className="bg-neutral-900">{KINDS[k].label}</option>)}
        </select>
        <select value={from} onChange={(e) => { setFrom(e.target.value); reset(); }} aria-label="From" className={`${field} w-64`}>
          <option value="">From…</option>
          {codes.filter(loaded).map((c) => <option key={c} value={c} className="bg-neutral-900">{label(c)}</option>)}
        </select>
        <select value={to} onChange={(e) => { setTo(e.target.value); setError(null); }} aria-label="To" className={`${field} w-64`}>
          <option value="">To…</option>
          {codes.filter((c) => String(c) !== from).map((c) => <option key={c} value={c} className="bg-neutral-900">{label(c)}{loaded(c) ? "" : " (free)"}</option>)}
        </select>
        {needsFile && (
          <>
            <button type="button" onClick={() => input.current?.click()} className="rounded-pill bg-white/10 px-3 py-1.5 text-xs">{file ? file.name : "Choose the original file…"}</button>
            <input ref={input} type="file" accept=".wav,.nam,.namb" hidden onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void f.arrayBuffer().then((b) => {
                const made = readUpload(f.name, new Uint8Array(b));
                if (kindOf(base) !== made.kind) throw new Error(`That file is not for a ${KINDS[kind].label} slot.`);
                setFile(made);
                setError(null);
              }).catch((x: unknown) => setError(x instanceof Error ? x.message : String(x)));
            }} />
          </>
        )}
        <button type="button" disabled={from === "" || !s.ready || s.busy || s.edited} onClick={() => void find()} className="rounded-pill bg-white/10 px-4 py-1.5 enabled:hover:bg-white/20 disabled:opacity-40">Find the patches</button>
      </div>
      <p className="text-xs text-silkscreen-3">Finding makes the pedal step through every patch, a few minutes with many. {s.edited ? "Save or discard your changes first." : ""}</p>
      {hits && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="min-w-0 flex-1 text-xs">{hits.length ? `${hits.length} patch(es): ${hits.map((h) => `${String(h.slot + 1).padStart(3, "0")} ${h.name}`).join(", ")}` : "No patch uses it."}</span>
          <button type="button" disabled={!hits.length || target === null || (needsFile && !file) || s.busy} onClick={() => void apply()} className="rounded-pill bg-white px-4 py-1.5 font-semibold text-black disabled:opacity-40">Move and relink</button>
        </div>
      )}
      {s.organizing && used && <p role="status" className="text-xs">{s.organizing} Do not unplug the pedal.</p>}
      {error && <p role="alert" className="text-xs text-led-warn">{error}</p>}
      {used && s.notice && !s.organizing && <p role="status" className={`text-xs ${s.notice.ok ? "text-silkscreen-2" : "text-led-warn"}`}>{s.notice.text}</p>}
    </section>
  );
}
