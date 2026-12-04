// Send an impulse response (.wav) or a NAM model (.nam) to a free slot of the pedal.
import { useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { UPLOAD_NAME } from "@/ampero/lib/files.mjs";
import { useAliases } from "@/ampero/names";
import { IR_BASE, NAM_BASE, readUpload, type Upload } from "@/ampero/transfer";
import { useAmpero } from "@/state/ampero";

export function UploadFiles() {
  const s = useAmpero(useShallow((st) => ({ ready: st.status === "ready", edited: st.edited, busy: st.scanning || st.saving || st.loading || st.swapping, organizing: st.organizing, notice: st.notice, upload: st.upload })));
  const device = useAliases((a) => a.device);
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<Upload | null>(null);
  const [name, setName] = useState("");
  const [slot, setSlot] = useState("");
  const [error, setError] = useState<string | null>(null);
  // The result line is shown only for a file sent from here
  const [sent, setSent] = useState(false);
  const base = file?.kind === "nam" ? NAM_BASE : IR_BASE;
  const free = file ? Array.from({ length: file.kind === "nam" ? 30 : 50 }, (_, i) => i).filter((i) => !device[base + i]) : [];
  const label = file?.kind === "nam" ? "NAM" : "User IR";

  const choose = async (f: File) => {
    setError(null);
    setFile(null);
    try {
      const made = readUpload(f.name, new Uint8Array(await f.arrayBuffer()));
      setFile(made);
      setName(made.name);
      setSlot("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const send = async () => {
    if (!file || slot === "" || !name.trim()) return;
    setSent(true);
    if (await s.upload(file, Number(slot), name.trim())) setFile(null);
  };

  return (
    <section aria-label="IR and NAM files" className="glass-float flex flex-col gap-3 rounded-2xl p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">IR and NAM files</h2>
        <span className="text-xs text-led-warn">experimental</span>
        <span className="flex-1" />
        <button type="button" disabled={!s.ready || s.busy} onClick={() => input.current?.click()} className="rounded-pill bg-white/10 px-4 py-1.5 enabled:hover:bg-white/20 disabled:opacity-40">Choose a .wav or .nam…</button>
        <input ref={input} type="file" accept=".wav,.nam,.namb" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void choose(f); }} />
      </div>
      <p className="text-xs text-silkscreen-3">Files go only to free slots, because the pedal cannot give one back. Not yet tested on this pedal: try one file and listen before sending more.</p>
      {file && (
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <input value={name} maxLength={UPLOAD_NAME} onChange={(e) => setName(e.target.value)} aria-label="Name on the pedal" className="w-52 rounded-lg border bg-background/60 px-3 py-1.5" />
          <select value={slot} onChange={(e) => setSlot(e.target.value)} aria-label={`Free ${label} slot`} className="rounded-lg border bg-background/60 px-3 py-1.5">
            <option value="">{free.length ? `Free ${label} slot…` : `No free ${label} slot`}</option>
            {free.map((i) => (
              <option key={i} value={i} className="bg-neutral-900">{label} {i + 1}</option>
            ))}
          </select>
          <button type="submit" disabled={slot === "" || !name.trim() || s.busy || s.edited} className="rounded-pill bg-white px-4 py-1.5 font-semibold text-black disabled:opacity-40">Send to the pedal</button>
          <span className="text-xs text-silkscreen-3">{file.note}</span>
        </form>
      )}
      {s.edited && file && <p className="text-xs text-silkscreen-3">Save or discard your changes first.</p>}
      {s.organizing && <p role="status" className="text-xs">{s.organizing} Do not unplug the pedal.</p>}
      {error && <p role="alert" className="text-xs text-led-warn">{error}</p>}
      {sent && s.notice && !s.organizing && <p role="status" className={`text-xs ${s.notice.ok ? "text-silkscreen-2" : "text-led-warn"}`}>{s.notice.text}</p>}
    </section>
  );
}
