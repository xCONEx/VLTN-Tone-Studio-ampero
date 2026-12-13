// The strip under the board, as in the editor: input level, patch volume, output level. The levels come from the pedal's USB audio.
import { useEffect, useRef, useState } from "react";
import { FLOOR_DB, isClip, meterPosition, openPedalAudio, type PedalAudio } from "@/ampero/levels";
import { useAmpero } from "@/state/ampero";
import { Tuner } from "./Tuner";

// v2: the dry input is on USB 7/8 (measured on a real Ampero II Stomp: 1/2 and 3/4 carry the processed output)
const KEY = "ampero.meters.v2";

interface Choice {
  on: boolean;
  /** First USB channel of each pair, 0-based */
  input: number;
  output: number;
}

function stored(): Choice {
  const fallback = { on: false, input: 6, output: 0 };
  try {
    return { ...fallback, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Choice>) };
  } catch {
    return fallback;
  }
}

export function LevelBar() {
  const volume = useAmpero((s) => s.patch?.volumes[s.scene] ?? 0);
  const locked = useAmpero((s) => s.loading || s.saving || s.swapping || s.scanning || s.sceneLocked);
  const setVolume = useAmpero((s) => s.setVolume);
  const [choice, setChoice] = useState<Choice>(stored);
  const [audio, setAudio] = useState<PedalAudio | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tuning, setTuning] = useState(false);
  const pedalTuner = useAmpero((s) => s.pedalTuner);
  const setPedalTuner = useAmpero((s) => s.setPedalTuner);
  const ready = useAmpero((s) => s.status === "ready");
  // The tuner listens to the first channel of the input pair (the dry guitar)
  const wave = tuning ? choice.input : undefined;
  const listening = choice.on || tuning;
  const update = (next: Partial<Choice>) => {
    const made = { ...choice, ...next };
    setChoice(made);
    try {
      localStorage.setItem(KEY, JSON.stringify(made));
    } catch {
      /* not remembered */
    }
  };

  useEffect(() => {
    if (!listening) return;
    let alive = true;
    let opened: PedalAudio | null = null;
    setError(null);
    openPedalAudio(wave).then(
      (a) => {
        if (!alive) return a.close();
        opened = a;
        setAudio(a);
      },
      (e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      alive = false;
      opened?.close();
      setAudio(null);
    };
  }, [listening, wave]);

  const pairs = audio ? Array.from({ length: Math.ceil(audio.channels.length / 2) }, (_, i) => 2 * i) : [];
  const pick = (label: string, value: number, change: (v: number) => void) =>
    pairs.length > 1 && (
      <select aria-label={`${label} USB channels`} value={value} onChange={(e) => change(Number(e.target.value))} className="rounded border bg-background/60 px-1 text-[11px]">
        {pairs.map((p) => (
          <option key={p} value={p} className="bg-neutral-900">USB {p + 1}/{p + 2}</option>
        ))}
      </select>
    );

  return (
    <section aria-label="Levels" className="flex shrink-0 flex-wrap items-center gap-4 rounded-xl bg-[var(--board)] px-4 py-2 shadow-[inset_0_0_0_1px_var(--seam)]">
      <div className="flex items-center gap-2">
        <span className="w-6 text-xs font-medium">In</span>
        <Meter name="Input" audio={audio} first={choice.input} />
        {audio && !audio.channels[choice.input] && <span className="text-[11px] text-silkscreen-3" title={`The app gets ${audio.channels.length} of the pedal's USB channels here`}>not available on this computer</span>}
        {pick("Input", choice.input, (input) => update({ input }))}
      </div>
      <label className="flex min-w-[16rem] flex-1 items-center gap-3 text-xs">
        <span className="whitespace-nowrap text-silkscreen-2">Patch volume</span>
        <input type="range" min={0} max={100} value={volume} disabled={locked} onChange={(e) => setVolume(Number(e.target.value))} onWheel={(e) => e.currentTarget.blur()} className="min-w-0 flex-1 accent-[var(--accent-stage)]" />
        <output className="w-8 text-right tabular-nums">{volume}</output>
      </label>
      <div className="flex items-center gap-2">
        {pick("Output", choice.output, (output) => update({ output }))}
        <Meter name="Output" audio={audio} first={choice.output} />
        <span className="w-8 text-xs font-medium">Out</span>
      </div>
      <button type="button" aria-pressed={choice.on} onClick={() => update({ on: !choice.on })} className="rounded-md bg-white/8 px-2.5 py-1 text-xs hover:bg-white/15">
        {choice.on ? "Meters off" : "Meters on"}
      </button>
      <button type="button" aria-pressed={tuning} onClick={() => setTuning(!tuning)} title="Tune on this screen, listening to the guitar over USB" className="rounded-md bg-white/8 px-2.5 py-1 text-xs hover:bg-white/15 aria-pressed:bg-white/25">
        Tuner
      </button>
      <button type="button" aria-pressed={pedalTuner} disabled={!ready} onClick={() => setPedalTuner(!pedalTuner)} title="Open or close the tuner on the pedal itself" className="rounded-md bg-white/8 px-2.5 py-1 text-xs hover:bg-white/15 disabled:opacity-40 aria-pressed:bg-white/25">
        Pedal tuner
      </button>
      {listening && !audio && !error && <p role="status" className="w-full text-xs text-silkscreen-3">Opening the pedal's audio. If macOS asks for the microphone, allow it.</p>}
      {listening && error && <p role="alert" className="w-full text-xs text-led-warn">{error}</p>}
      {tuning && audio && <Tuner audio={audio} />}
    </section>
  );
}

/** Two bars with a peak mark and a clip lamp that stays lit until clicked. Drawn straight into the elements, not through React. */
function Meter({ name, audio, first }: { name: string; audio: PedalAudio | null; first: number }) {
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const peaks = useRef<(HTMLSpanElement | null)[]>([]);
  const readout = useRef<HTMLOutputElement>(null);
  const lamp = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!audio) return;
    const readers = [audio.channels[first], audio.channels[first + 1] ?? audio.channels[first]];
    if (!readers[0]) return;
    const level = [FLOOR_DB, FLOOR_DB];
    const hold = [FLOOR_DB, FLOOR_DB];
    const held = [0, 0];
    let frame = 0;
    let last = performance.now();
    const draw = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      readers.forEach((read, i) => {
        const db = read!();
        level[i] = Math.max(db, level[i] - 30 * dt);
        if (db >= hold[i] || now - held[i] > 1500) {
          hold[i] = db;
          held[i] = now;
        }
        if (isClip(db)) lamp.current?.setAttribute("data-clip", "true");
        const bar = bars.current[i];
        if (bar) bar.style.transform = `scaleX(${1 - meterPosition(level[i])})`;
        const mark = peaks.current[i];
        if (mark) mark.style.left = `${meterPosition(hold[i]) * 100}%`;
      });
      const top = Math.max(...hold);
      if (readout.current) readout.current.textContent = top <= FLOOR_DB ? "−∞" : top.toFixed(0);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      bars.current.forEach((b) => b && (b.style.transform = "scaleX(1)"));
      if (readout.current) readout.current.textContent = "";
    };
  }, [audio, first]);
  return (
    <div className="flex items-center gap-1.5">
      <div className="flex w-40 flex-col gap-0.5" role="img" aria-label={`${name} level`}>
        {[0, 1].map((i) => (
          <span key={i} className="relative block h-1.5 overflow-hidden rounded-sm bg-[linear-gradient(90deg,#2fbf71_0_70%,#f2a93b_70%_92%,#e5484d_92%)]">
            <span ref={(el) => { bars.current[i] = el; }} className="absolute inset-0 origin-right bg-[#232325]" />
            <span ref={(el) => { peaks.current[i] = el; }} className="absolute top-0 left-0 h-full w-0.5 bg-white/70" />
          </span>
        ))}
      </div>
      <output ref={readout} className="w-7 text-right text-[11px] tabular-nums text-silkscreen-3" />
      <button ref={lamp} type="button" aria-label={`${name} clip, click to clear`} onClick={(e) => e.currentTarget.removeAttribute("data-clip")} className="size-2.5 rounded-full bg-white/12 data-[clip=true]:bg-red-500" />
    </div>
  );
}
