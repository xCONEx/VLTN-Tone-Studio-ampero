import { useId, useRef } from "react";
import { KNOBS, type KnobLook } from "./pedal-look";

interface DialProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  def: number;
  size?: number;
  display: string;
  /** Colour of the writing and the arc, for the surface the knob sits on */
  ink?: string;
  /** Colours of the knob itself; silver by default */
  look?: KnobLook;
  onChange: (value: number) => void;
}

const SWEEP = 270;

/** A round knob. Drag up or down to turn it, double-click for the default, arrow keys for single steps. */
export function Dial({ label, value, min, max, step, def, size = 44, display, ink, look = KNOBS[1]!, onChange }: DialProps) {
  const drag = useRef<{ y: number; value: number } | null>(null);
  const span = max - min || 1;
  const turn = (value - min) / span;
  const angle = -SWEEP / 2 + turn * SWEEP;
  const snap = (v: number) => Math.min(max, Math.max(min, Math.round((v - min) / (step || 1)) * (step || 1) + min));
  const r = size / 2;
  const metal = useId();
  const arc = (from: number, to: number, radius: number) => {
    const p = (a: number) => [r + radius * Math.sin((a * Math.PI) / 180), r - radius * Math.cos((a * Math.PI) / 180)];
    const [x1, y1] = p(from);
    const [x2, y2] = p(to);
    return `M ${x1} ${y1} A ${radius} ${radius} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`;
  };
  return (
    <div className="flex flex-col items-center gap-0.5 text-center" style={{ width: Math.max(size + 14, 52), color: ink }}>
      <b className="text-[11px] tabular-nums">{display}</b>
      <svg
        role="slider"
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        tabIndex={0}
        width={size}
        height={size}
        className="cursor-ns-resize touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-primary"
        onPointerDown={(e) => {
          (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
          drag.current = { y: e.clientY, value };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const next = snap(drag.current.value + ((drag.current.y - e.clientY) / 160) * span);
          if (next !== value) onChange(next);
        }}
        onPointerUp={() => (drag.current = null)}
        onDoubleClick={() => onChange(def)}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowRight") onChange(snap(value + (step || 1)));
          if (e.key === "ArrowDown" || e.key === "ArrowLeft") onChange(snap(value - (step || 1)));
        }}
      >
        <path d={arc(-SWEEP / 2, SWEEP / 2, r - 2)} fill="none" stroke="currentColor" strokeOpacity={0.22} strokeWidth={2.5} strokeLinecap="round" />
        {turn > 0 && <path d={arc(-SWEEP / 2, angle, r - 2)} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" />}
        {/* A turned metal cap, lit from the upper left */}
        <defs>
          <radialGradient id={metal} cx="35%" cy="28%" r="80%">
            <stop offset="0" stopColor={look.cap[0]} />
            <stop offset="1" stopColor={look.cap[1]} />
          </radialGradient>
        </defs>
        <circle cx={r} cy={r + 1.5} r={r - 6} fill="rgb(0 0 0 / 0.45)" />
        <circle cx={r} cy={r} r={r - 6} fill={look.skirt} stroke="rgb(0 0 0 / 0.45)" />
        <circle cx={r} cy={r} r={r - 9} fill={`url(#${metal})`} stroke="rgb(255 255 255 / 0.55)" strokeWidth={0.75} />
        <line x1={r} y1={r} x2={r + (r - 9) * Math.sin((angle * Math.PI) / 180)} y2={r - (r - 9) * Math.cos((angle * Math.PI) / 180)} stroke={look.mark} strokeWidth={2.5} strokeLinecap="round" />
      </svg>
      <span className="max-w-full truncate text-[10px] font-medium opacity-80">{label}</span>
    </div>
  );
}
