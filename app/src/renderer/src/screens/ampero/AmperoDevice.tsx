import { useEffect, useRef, useState } from "react";
import { addBackup, downloadPrst, fromBase64, parseExport, removeBackup } from "@/ampero/backups";
import { presetOfDump } from "@/ampero/lib/files.mjs";
import { diagnosticsText } from "@/ampero/diagnostics";
import { host } from "@/host";
import { InstallPack } from "./InstallPack";
import { PatchMidi } from "./PatchMidi";
import { PedalSettings } from "./PedalSettings";
import { ReplaceFile } from "./ReplaceFile";
import { UploadFiles } from "./UploadFiles";
import { PORT_RE } from "@/ampero/lib/session.mjs";
import { useShallow } from "zustand/react/shallow";
import { useAmpero, useAmperoModel } from "@/state/ampero";
import { usePedalMode, VALETON_ENABLED } from "@/state/pedal-mode";

type Check = { name: string; ok: boolean | null; detail: string; hint?: string };

/** Connection and checks for the Hotone Ampero II: the MIDI port, whether it answers, and what to do when it does not. */
export function AmperoDevice() {
  const model = useAmperoModel();
  const s = useAmpero(useShallow((st) => ({ status: st.status, error: st.error, port: st.port, firmware: st.firmware, names: st.names, current: st.current, connect: st.connect })));
  const setMode = usePedalMode((m) => m.setMode);
  const ports = usePorts();
  const ready = s.status === "ready";
  const found = ports.some((p) => PORT_RE.test(p));
  const checks: Check[] = [
    { name: "MIDI access", ok: ports.length > 0 || ready, detail: ready || ports.length ? "Allowed" : "Not allowed yet", hint: "Tone Studio asks for MIDI access when it starts. Allow it." },
    { name: "Ampero port", ok: found || ready, detail: found || ready ? `Found ${s.port || ports.find((p) => PORT_RE.test(p))}` : `No Ampero port. Visible ports: ${ports.join(", ") || "none"}`, hint: "Use a data cable, plug it straight into the computer, and switch the pedal on." },
    { name: "The pedal answers", ok: ready ? true : s.status === "error" ? false : null, detail: ready ? `Firmware ${s.firmware}, ${s.names.length} slots` : (s.error ?? "Waiting…"), hint: "Close Hotone's Ampero editor: only one app can talk to the pedal at a time." },
  ];
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async () => {
    const text = diagnosticsText({
      app: await host.app.version().catch(() => "unknown"),
      system: `${host.platform}, ${navigator.userAgent}`,
      status: s.status,
      error: s.error,
      port: s.port,
      ports,
      firmware: s.firmware,
      slots: s.names.length,
      checks,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopied("Copied. Paste it in your message.");
    } catch {
      setCopied("Could not copy. Select the text of the checks instead.");
    }
  };
  return (
    <main className="flex h-full min-h-0 flex-col gap-4 overflow-auto px-7 pb-4 text-sm" data-testid="ampero-device">
      <header className="flex items-center gap-4">
        <h1 className="text-[28px] leading-tight font-medium">Device</h1>
        <span className={`rounded-pill px-3 py-1 text-xs ${ready ? "bg-led-on/20 text-green-300" : "bg-white/10 text-silkscreen-2"}`}>{ready ? "Connected" : "Not connected"}</span>
        <button type="button" onClick={() => void s.connect()} disabled={s.status === "connecting" || s.status === "reading"} className="ml-auto rounded-pill bg-white px-4 py-2 font-semibold text-black disabled:opacity-50">
          {ready ? "Check again" : "Connect now"}
        </button>
      </header>

      <section className="glass-float rounded-2xl p-5" aria-label="Pedal">
        <h2 className="text-lg font-semibold">Hotone {model}</h2>
        {model !== "Ampero II Stomp" && (
          <p className="mt-2 rounded-lg bg-led-warn/15 px-3 py-2 text-xs text-silkscreen-2" data-testid="untested-pedal">
            Experimental for the {model}: reading, live knobs, models, scenes, volume and Save are on. Moving blocks, settings, global EQ, IR and NAM files and restoring presets stay off until they are tried on a real one. Make a backup first, and tell us how it went.
          </p>
        )}
        <dl className="mt-3 grid grid-cols-[10rem_1fr] gap-y-1.5">
          <dt className="text-silkscreen-3">Port</dt>
          <dd>{s.port || "—"}</dd>
          <dt className="text-silkscreen-3">Firmware</dt>
          <dd>{s.firmware || "—"}</dd>
          <dt className="text-silkscreen-3">Patches</dt>
          <dd>{ready ? `${s.names.filter((n) => n.trim() !== "Empty").length} used of ${s.names.length}` : "—"}</dd>
          <dt className="text-silkscreen-3">Active patch</dt>
          <dd>{ready && s.current !== null ? `${s.current + 1} ${s.names[s.current]?.trim()}` : "—"}</dd>
        </dl>
      </section>

      <section className="glass-float rounded-2xl p-5" aria-label="Diagnostics">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold">Diagnostics</h2>
          <span className="flex-1" />
          {copied && <span role="status" className="text-xs text-silkscreen-2">{copied}</span>}
          <button type="button" onClick={() => void copy()} className="rounded-pill bg-white/10 px-3 py-1 hover:bg-white/20">
            Copy diagnostics
          </button>
        </div>
        <ul className="flex flex-col divide-y divide-white/10">
          {checks.map((c) => (
            <li key={c.name} className="grid grid-cols-[1.5rem_11rem_1fr] gap-3 py-3">
              <span aria-hidden className={c.ok === true ? "text-green-400" : c.ok === false ? "text-red-400" : "text-silkscreen-3"}>
                {c.ok === true ? "✓" : c.ok === false ? "✕" : "○"}
              </span>
              <span className="font-medium">{c.name}</span>
              <span>
                {c.detail}
                {c.ok === false && c.hint && <span className="mt-0.5 block text-silkscreen-3">{c.hint}</span>}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <PedalSettings />

      <PatchMidi />

      <BackupsSection />

      <InstallPack />

      <UploadFiles />

      <ReplaceFile />

      <section className="glass-float rounded-2xl p-5" aria-label="Safety">
        <h2 className="text-lg font-semibold">What Tone Studio does to the pedal</h2>
        <ul className="mt-2 list-disc pl-5 text-silkscreen-2">
          <li>Reading patches never changes what they hold. Reading another slot makes the pedal step to it.</li>
          <li>Pedal settings change only when you change one, and are read back.</li>
          <li>Knobs, switches and scenes are live edits. They are lost when you change patch unless you save.</li>
          <li>Save, Import, Restore and Organise write a slot only after you ask, and first copy the patch as it was to the backups below. IRs and NAM models go only to free slots. Firmware and factory-reset commands are never sent.</li>
        </ul>
      </section>

      {VALETON_ENABLED && <p className="text-xs text-silkscreen-3">
        Using a Valeton pedal?{" "}
        <button type="button" className="underline" onClick={() => setMode("valeton")}>
          Switch to Valeton
        </button>
      </p>}
    </main>
  );
}

/** The names of the MIDI outputs the browser can see, refreshed when one appears or goes away. */
function usePorts(): string[] {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    let access: MIDIAccess | null = null;
    const read = () => access && setNames([...access.outputs.values()].filter((p) => p.state !== "disconnected").map((p) => p.name ?? ""));
    void navigator.requestMIDIAccess?.({ sysex: true }).then((a) => {
      access = a;
      a.onstatechange = read;
      read();
    }).catch(() => {});
    return () => {
      if (access) access.onstatechange = null;
    };
  }, [setNames]);
  return names;
}


const when = (t: number) => new Date(t).toLocaleString();

/** Copies of patches: the ones kept before each Save, a backup of every patch to a file, and files read back in. */
function BackupsSection() {
  const backups = useAmpero((s) => s.backups);
  const refresh = useAmpero((s) => s.refreshBackups);
  const fillLibrary = useAmpero((s) => s.importSummaries);
  const backupAll = useAmpero((s) => s.backupAll);
  const progress = useAmpero((s) => s.backupProgress);
  const cancel = useAmpero((s) => s.cancelScan);
  const ready = useAmpero((s) => s.status === "ready");
  const edited = useAmpero((s) => s.edited);
  const restore = useAmpero((s) => s.importPreset);
  const busy = useAmpero((s) => s.scanning || s.saving || s.loading || s.swapping);
  const file = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<string | null>(null);
  const shown = backups.slice(0, 20);

  const readFile = async (f: File) => {
    const items = parseExport(await f.text());
    if (!items) return setNote("That file is not an Ampero patch backup.");
    fillLibrary(items);
    try {
      for (const i of items) addBackup({ slot: i.slot, name: i.name, reason: "manual", raw: i.raw });
      refresh();
      setNote(`${items.length} patch${items.length === 1 ? "" : "es"} added to the backups. The Library now shows their chains. Use Restore to put one back on the pedal.`);
    } catch {
      setNote("The backups could not be stored on this computer.");
    }
  };

  return (
    <section className="glass-float rounded-2xl p-5" aria-label="Backups">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">Backups</h2>
        <span className="text-silkscreen-3">{backups.length} kept on this computer</span>
        <span className="flex-1" />
        <button type="button" disabled={!ready || edited || !!progress} onClick={() => void backupAll()} className="rounded-pill bg-white px-4 py-1.5 font-semibold text-black disabled:opacity-40">
          {progress ? `Reading ${progress.done} of ${progress.total}…` : "Back up every patch to a file"}
        </button>
        {progress && (
          <button type="button" onClick={cancel} className="rounded-pill bg-white/10 px-4 py-1.5 hover:bg-white/20">
            Stop
          </button>
        )}
        <button type="button" onClick={() => file.current?.click()} className="rounded-pill bg-white/10 px-4 py-1.5 hover:bg-white/20">
          Import a backup file…
        </button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void readFile(f); }} />
      </div>
      <p className="mt-2 text-xs text-silkscreen-3">
        Before every Save, the patch as it was stored is copied here. A backup of every patch is a ZIP of .prst files, and making it makes the pedal step through its patches for a few minutes and then return to the one you are on; it needs no unsaved changes.
      </p>
      {note && <p className="mt-2 text-xs text-silkscreen-2">{note}</p>}
      {shown.length === 0 ? (
        <p className="mt-4 text-silkscreen-3">No copies yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-white/10">
          {shown.map((b) => (
            <li key={b.id} className="grid grid-cols-[3rem_minmax(0,1fr)_11rem_auto] items-center gap-3 py-2">
              <span className="tabular-nums text-silkscreen-3">{String(b.slot + 1).padStart(3, "0")}</span>
              <span className="truncate">
                {b.name || "(no name)"} <span className="text-xs text-silkscreen-3">{b.reason === "before-save" ? "before a save" : b.reason === "before-organize" ? "before writing" : "added by hand"}</span>
              </span>
              <span className="text-xs text-silkscreen-3">{when(b.time)}</span>
              <span className="flex gap-1">
                <button type="button" onClick={() => { try { downloadPrst(b.slot, b.name, fromBase64(b.raw)); } catch (e) { setNote(e instanceof Error ? e.message : String(e)); } }} className="rounded-pill bg-white/10 px-3 py-1 hover:bg-white/20">
                  Export .prst
                </button>
                <button type="button" disabled={!ready || edited || busy} onClick={() => { if (confirm(`Put "${b.name}" back into slot ${b.slot + 1}?\n\nExperimental: not yet tested on this pedal. What the slot holds now is copied first.`)) void restore(b.slot, presetOfDump(fromBase64(b.raw))).then((ok) => setNote(ok ? `Slot ${b.slot + 1} restored and read back.` : (useAmpero.getState().notice?.text ?? null))); }} className="rounded-pill bg-white/10 px-3 py-1 enabled:hover:bg-white/20 disabled:opacity-40">
                  Restore
                </button>
                <button type="button" aria-label={`Remove the copy of ${b.name}`} onClick={() => { removeBackup(b.id); refresh(); }} className="rounded-pill px-2 py-1 text-silkscreen-3 hover:text-silkscreen">
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
