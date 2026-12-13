// On-screen tuner: the pitch of the dry guitar from the pedal's USB audio. It asks the pedal nothing.
import { useEffect, useState } from "react";
import type { PedalAudio } from "@/ampero/levels";
import { detectPitch, noteOf } from "@/ampero/pitch";

export function Tuner({ audio }: { audio: PedalAudio }) {
  const [hz, setHz] = useState<number | null>(null);
  useEffect(() => {
    const read = audio.wave;
    if (!read) return;
    const last: number[] = [];
    let quiet = 0;
    const timer = setInterval(() => {
      const { samples, rate } = read();
      const got = detectPitch(samples, rate);
      if (got === null) {
        // Hold the last note for a moment, so the reading does not flicker between pick strokes
        if (++quiet > 8) {
          last.length = 0;
          setHz(null);
        }
        return;
      }
      quiet = 0;
      last.push(got);
      if (last.length > 5) last.shift();
      setHz([...last].sort((a, b) => a - b)[last.length >> 1]);
    }, 70);
    return () => clearInterval(timer);
  }, [audio]);

  if (!audio.wave) return <p role="status" className="w-full text-xs text-led-warn">The on-screen tuner needs the app's own audio reader, which did not open here. Use the pedal tuner.</p>;

  const note = hz === null ? null : noteOf(hz);
  const tuned = note !== null && Math.abs(note.cents) <= 3;
  return (
    <div role="group" aria-label="Tuner" className="flex w-full items-center gap-4 py-1">
      <output className={`w-20 text-center text-3xl font-semibold tabular-nums ${tuned ? "text-green-400" : ""}`}>
        {note ? note.name : "–"}
        {note && <span className="text-sm text-silkscreen-3">{note.octave}</span>}
      </output>
      <span className="text-xs text-silkscreen-3">♭</span>
      <div className="relative h-3 min-w-0 flex-1 rounded-full bg-[#232325]" aria-hidden>
        <span className="absolute top-0 left-1/2 h-full w-0.5 bg-white/40" />
        {note && <span className={`absolute top-[-3px] h-[18px] w-1.5 -translate-x-1/2 rounded-sm ${tuned ? "bg-green-400" : "bg-amber-400"}`} style={{ left: `${50 + note.cents}%` }} />}
      </div>
      <span className="text-xs text-silkscreen-3">♯</span>
      <span className="w-32 text-right text-xs tabular-nums text-silkscreen-2">{note ? `${note.cents > 0 ? "+" : ""}${note.cents} cents · ${hz!.toFixed(1)} Hz` : "Play one string"}</span>
    </div>
  );
}
