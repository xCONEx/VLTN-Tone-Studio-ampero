// Install new presets into empty slots, choosing where each User IR, NAM model or Sound Clone they ask for comes from.
import { useMemo, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { decodePrst, presetName } from "@/ampero/lib/files.mjs";
import { useAliases } from "@/ampero/names";
import { KINDS, kindOf, packRefs, packSlots, readNamesFile, refLabel, relink, sourcesByName, type PackPreset, type Source } from "@/ampero/pack";
import { readUpload, type Upload } from "@/ampero/transfer";
import { useAmpero } from "@/state/ampero";

export function InstallPack() {
  const s = useAmpero(useShallow((st) => ({ ready: st.status === "ready", names: st.names, edited: st.edited, busy: st.scanning || st.saving || st.loading || st.swapping, organizing: st.organizing, notice: st.notice, install: st.installPack })));
  const device = useAliases((a) => a.device);
  const names = useAliases((a) => a.all);
  const input = useRef<HTMLInputElement>(null);
  const [presets, setPresets] = useState<PackPreset[]>([]);
  const [files, setFiles] = useState<Upload[]>([]);
  const [first, setFirst] = useState("");
  const [sources, setSources] = useState<Record<number, Source>>({});
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [wanted, setWanted] = useState<Record<string, string>>({});
  const refs = useMemo(() => packRefs(presets), [presets]);
  const auto = useMemo(() => sourcesByName(refs.map((r) => r.code), wanted, device, names, files), [refs, wanted, device, names, files]);
  const empty = s.names.map((n, i) => (n.trim() === "Empty" ? i : -1)).filter((i) => i >= 0);
  const slots = useMemo(() => {
    if (!presets.length || first === "") return null;
    try {
      return { list: packSlots(s.names, Number(first), presets.length) };
    } catch (e) {
      return { problem: e instanceof Error ? e.message : String(e) };
    }
  }, [s.names, first, presets.length]);

  const choose = async (list: FileList) => {
    setError(null);
    setSent(false);
    const made: PackPreset[] = [];
    const extra: Upload[] = [];
    const problems: string[] = [];
    const found: Record<string, string> = {};
    const unclear = new Set<string>();
    for (const f of Array.from(list)) {
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        if (/\.prst$/i.test(f.name)) made.push({ file: f.name, preset: decodePrst(bytes) });
        else if (/\.json$/i.test(f.name)) {
          for (const [code, name] of Object.entries(readNamesFile(new TextDecoder().decode(bytes)))) {
            if (found[code] !== undefined && found[code] !== name) unclear.add(code);
            found[code] = name;
          }
        } else extra.push(readUpload(f.name, bytes));
      } catch (e) {
        problems.push(`${f.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    // Two presets that call the same slot by different names: left for the person to choose
    for (const code of unclear) delete found[code];
    setWanted(found);
    setPresets(made);
    setFiles(extra);
    setSources({});
    setFirst("");
    setError(problems.join(" ") || (made.length ? null : "Choose at least one .prst preset."));
  };

  const sourceOf = (code: number): Source => sources[code] ?? auto[code] ?? { from: "keep" };
  const waiting = refs.some((r) => sourceOf(r.code).from.startsWith("file:") && sourceOf(r.code).to === undefined);

  const install = async () => {
    if (!slots?.list || waiting) return;
    const map = new Map<number, number>();
    const uploads: { upload: Upload; slot: number; name: string }[] = [];
    for (const { code } of refs) {
      const source = sourceOf(code);
      const kind = kindOf(code)!;
      if (source.from.startsWith("slot:")) map.set(code, Number(source.from.slice(5)));
      else if (source.from.startsWith("file:")) {
        const upload = files[Number(source.from.slice(5))];
        uploads.push({ upload, slot: source.to!, name: upload.name });
        map.set(code, KINDS[kind].base + source.to!);
      }
    }
    const targets = uploads.map((u) => `${u.upload.kind}:${u.slot}`);
    if (new Set(targets).size !== targets.length) return setError("Two files are set to go to the same slot.");
    const where = slots.list.map((i) => i + 1).join(", ");
    if (!confirm(`Install ${presets.length} preset(s) into slot(s) ${where}${uploads.length ? ` and send ${uploads.length} file(s)` : ""}?\n\nExperimental: not yet tested on this pedal. Only empty slots are written.`)) return;
    setError(null);
    setSent(true);
    const done = await s.install(presets.map((p, i) => ({ slot: slots.list![i], preset: relink(p.preset, map) })), uploads);
    if (done) setPresets([]);
  };

  const field = "rounded-md border bg-background/60 px-2 py-1";
  return (
    <section aria-label="Install presets" className="glass-float flex flex-col gap-3 rounded-2xl p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">Install new presets</h2>
        <span className="text-xs text-led-warn">experimental</span>
        <span className="flex-1" />
        <button type="button" disabled={!s.ready || s.busy} onClick={() => input.current?.click()} className="rounded-pill bg-white/10 px-4 py-1.5 enabled:hover:bg-white/20 disabled:opacity-40">Choose .prst, .wav, .nam and .names.json files…</button>
        <input ref={input} type="file" multiple accept=".prst,.wav,.nam,.namb,.json" hidden onChange={(e) => { const list = e.target.files; if (list?.length) void choose(list).finally(() => (e.target.value = "")); }} />
      </div>
      <p className="text-xs text-silkscreen-3">The presets go to empty slots. If they ask for a User IR, NAM model or Sound Clone whose slot holds something else on your pedal, point them somewhere else here: only the new presets change.</p>
      {presets.length > 0 && (
        <>
          <label className="flex flex-wrap items-center gap-2">
            <span>Install {presets.length} preset(s) from slot</span>
            <select value={first} onChange={(e) => setFirst(e.target.value)} aria-label="First slot" className={field}>
              <option value="">Choose an empty slot…</option>
              {empty.map((i) => <option key={i} value={i} className="bg-neutral-900">{String(i + 1).padStart(3, "0")}</option>)}
            </select>
          </label>
          <ol className="text-xs text-silkscreen-2">
            {presets.map((p, i) => <li key={p.file}>{slots?.list ? `${String(slots.list[i] + 1).padStart(3, "0")}  ` : ""}{presetName(p.preset)} <span className="text-silkscreen-3">{p.file}</span></li>)}
          </ol>
          {slots?.problem && <p className="text-xs text-led-warn">{slots.problem}</p>}
          {refs.length > 0 && (
            <ul className="flex flex-col divide-y divide-white/8">
              {refs.map(({ code, usedBy }) => {
                const kind = kindOf(code)!;
                const { base, slots: count, label } = KINDS[kind];
                const source = sourceOf(code);
                const mine = names[String(code)];
                const usable = files.map((f, i) => ({ f, i })).filter(({ f }) => f.kind === kind);
                const free = Array.from({ length: count }, (_, i) => i).filter((i) => !device[String(base + i)]);
                const set = (next: Source) => setSources((all) => ({ ...all, [code]: next }));
                return (
                  <li key={code} className="flex flex-wrap items-center gap-3 py-2">
                    <span className="w-56">
                      <b className="font-medium">{refLabel(code)}</b>
                      <span className="block text-xs text-silkscreen-3">on your pedal: {mine ?? (kind === "clone" ? "name unknown" : "free")}</span>
                      {wanted[String(code)] && <span className={`block text-xs ${auto[code] ? "text-silkscreen-3" : "text-led-warn"}`}>wants “{wanted[String(code)]}”: {auto[code] ? "found by name" : "not found"}</span>}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs text-silkscreen-3" title={usedBy.join("\n")}>used by {usedBy.join(", ")}</span>
                    <select value={source.from} onChange={(e) => set({ from: e.target.value })} aria-label={`Source for ${refLabel(code)}`} className={`${field} w-72`}>
                      <option value="keep" className="bg-neutral-900">Keep {refLabel(code)}</option>
                      {usable.map(({ f, i }) => <option key={`f${i}`} value={`file:${i}`} className="bg-neutral-900">Send the file “{f.name}”</option>)}
                      {Array.from({ length: count }, (_, i) => base + i).filter((c) => c !== code && (kind === "clone" || device[String(c)])).map((c) => (
                        <option key={c} value={`slot:${c}`} className="bg-neutral-900">Use {refLabel(c)}{names[String(c)] ? `: ${names[String(c)]}` : ""}</option>
                      ))}
                    </select>
                    {source.from.startsWith("file:") && (
                      <select value={source.to ?? ""} onChange={(e) => set({ ...source, to: e.target.value === "" ? undefined : Number(e.target.value) })} aria-label={`Free slot for ${refLabel(code)}`} className={field}>
                        <option value="">Free {label}…</option>
                        {free.map((i) => <option key={i} value={i} className="bg-neutral-900">{label} {i + 1}</option>)}
                      </select>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex items-center gap-3">
            {s.edited && <span className="text-xs text-silkscreen-3">Save or discard your changes first.</span>}
            <span className="flex-1" />
            <button type="button" disabled={!slots?.list || waiting || s.busy || s.edited} onClick={() => void install()} className="rounded-pill bg-white px-4 py-1.5 font-semibold text-black disabled:opacity-40">Install</button>
          </div>
        </>
      )}
      {s.organizing && sent && <p role="status" className="text-xs">{s.organizing} Do not unplug the pedal.</p>}
      {error && <p role="alert" className="text-xs text-led-warn">{error}</p>}
      {sent && s.notice && !s.organizing && <p role="status" className={`text-xs ${s.notice.ok ? "text-silkscreen-2" : "text-led-warn"}`}>{s.notice.text}</p>}
    </section>
  );
}
