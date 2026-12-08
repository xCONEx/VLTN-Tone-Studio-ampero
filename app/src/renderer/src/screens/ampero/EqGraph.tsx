// The global EQ as a curve, like Hotone's editor: drag a point to move its frequency (and its gain, for the bands that have one). The
// value goes to the pedal when the point is let go.
import { useMemo, useRef, useState } from "react";
import { EQ_BANDS, EQ_RANGES } from "@/ampero/lib/eq.mjs";
import { bandsOf, curveDb, type Band } from "@/ampero/eq-curve";

const W = 640, H = 200, PAD = 28;
const F_MIN = 20, F_MAX = 20000, DB = 25;
const COLORS = ["#c2865a", "#c7d94a", "#4cc38a", "#2dd4bf", "#3b82f6", "#6d7cff", "#a855f7", "#e879f9"];
const FREQ_TICKS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];

const x = (f: number) => PAD + ((Math.log10(f) - Math.log10(F_MIN)) / (Math.log10(F_MAX) - Math.log10(F_MIN))) * (W - 2 * PAD);
const y = (db: number) => H / 2 - (Math.max(-DB, Math.min(DB, db)) / DB) * (H / 2 - 12);
const fOf = (px: number) => Math.pow(10, Math.log10(F_MIN) + ((px - PAD) / (W - 2 * PAD)) * (Math.log10(F_MAX) - Math.log10(F_MIN)));
const dbOf = (py: number) => ((H / 2 - py) / (H / 2 - 12)) * DB;
const label = (f: number) => (f >= 1000 ? `${f / 1000}k` : `${f}`);

interface Props {
  values: number[];
  on: boolean;
  disabled: boolean;
  /** One value of the EQ by its index (see EQ_BANDS); resolves once the pedal kept it */
  set(index: number, value: number): Promise<void>;
}

export function EqGraph({ values, on, disabled, set }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ band: number; freq: number; gain: number } | null>(null);
  const bands = useMemo(() => {
    const b = bandsOf(values);
    if (drag) b[drag.band] = { ...b[drag.band], freq: drag.freq, gain: drag.gain };
    return b;
  }, [values, drag]);
  const path = useMemo(() => {
    const pts: string[] = [];
    for (let i = 0; i <= 240; i++) {
      const f = Math.pow(10, Math.log10(F_MIN) + (i / 240) * (Math.log10(F_MAX) - Math.log10(F_MIN)));
      pts.push(`${i ? "L" : "M"}${x(f).toFixed(1)} ${y(curveDb(bands, f)).toFixed(1)}`);
    }
    return pts.join(" ");
  }, [bands]);

  const point = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return { px: ((e.clientX - r.left) / r.width) * W, py: ((e.clientY - r.top) / r.height) * H };
  };
  const clampF = (f: number) => Math.round(Math.max(EQ_RANGES.freq[0], Math.min(EQ_RANGES.freq[1], f)));
  const clampG = (g: number) => Math.round(Math.max(EQ_RANGES.gain[0], Math.min(EQ_RANGES.gain[1], g)) * 10) / 10;

  const release = async () => {
    if (!drag) return;
    const d = drag;
    const b = EQ_BANDS[d.band];
    try {
      if (d.freq !== values[b.freq]) await set(b.freq, d.freq);
      if (b.gain !== undefined && d.gain !== values[b.gain]) await set(b.gain, d.gain);
    } finally {
      setDrag(null);
    }
  };

  return (
    <svg ref={svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Global EQ curve" className={`w-full max-w-3xl touch-none select-none rounded-lg bg-[#121214] ${on ? "" : "opacity-50"}`}>
      {[-20, -15, -10, -5, 0, 5, 10, 15, 20].map((db) => (
        <g key={db}>
          <line x1={PAD} x2={W - PAD} y1={y(db)} y2={y(db)} stroke="white" strokeOpacity={db === 0 ? 0.22 : 0.07} />
          <text x={PAD - 6} y={y(db) + 3} textAnchor="end" fontSize="8" fill="white" fillOpacity={0.45}>{db}</text>
        </g>
      ))}
      {FREQ_TICKS.map((f) => (
        <g key={f}>
          <line x1={x(f)} x2={x(f)} y1={12} y2={H - 12} stroke="white" strokeOpacity={0.07} />
          <text x={x(f)} y={H - 2} textAnchor="middle" fontSize="8" fill="white" fillOpacity={0.45}>{label(f)}</text>
        </g>
      ))}
      <path d={path} fill="none" stroke="var(--accent-stage)" strokeWidth={2} />
      {/* Bands that are off first, so a band that is on stays on top where points meet */}
      {bands.map((b: Band, i) => ({ b, i })).sort((p, q) => Number(p.b.on) - Number(q.b.on) || Number(drag?.band === p.i) - Number(drag?.band === q.i)).map(({ b, i }) => {
        const hasGain = EQ_BANDS[i].gain !== undefined;
        return (
          <circle
            key={EQ_BANDS[i].name}
            cx={x(b.freq)}
            cy={y(hasGain ? b.gain : 0)}
            r={6}
            fill={b.on ? "#121214" : "transparent"}
            stroke={COLORS[i]}
            strokeWidth={2}
            strokeOpacity={b.on ? 1 : 0.4}
            className={disabled ? "" : "cursor-grab"}
            aria-label={`${EQ_BANDS[i].name}: ${Math.round(b.freq)} Hz${hasGain ? `, ${b.gain} dB` : ""}`}
            onPointerDown={(e) => {
              if (disabled) return;
              (e.currentTarget as SVGCircleElement).setPointerCapture(e.pointerId);
              setDrag({ band: i, freq: b.freq, gain: hasGain ? b.gain : 0 });
            }}
            onPointerMove={(e) => {
              if (!drag || drag.band !== i) return;
              const { px, py } = point(e);
              setDrag({ band: i, freq: clampF(fOf(px)), gain: hasGain ? clampG(dbOf(py)) : 0 });
            }}
            onPointerUp={() => void release()}
          >
            <title>{EQ_BANDS[i].name}</title>
          </circle>
        );
      })}
    </svg>
  );
}
