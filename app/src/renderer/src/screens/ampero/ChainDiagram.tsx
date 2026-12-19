import { useMemo, useState } from "react";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { modelByCode } from "@/ampero/catalog";
import { MODULE_NAMES, chainOf } from "@/ampero/chain";
import { displayName, useAliases } from "@/ampero/names";
import type { Patch } from "@/ampero/lib/protocol.mjs";
import { readRouting } from "@/ampero/lib/stage.mjs";
import { analyseRouting, describeRouting, ioCaption, positionLabel } from "@/ampero/routing";

// The LED colours of the pedal, by module name
const COLOURS: Record<string, string> = { DYN: "#35d0e6", EQ: "#35d0e6", FREQ: "#5a96ff", AMP: "#5a96ff", WAH: "#b184ff", VOL: "#b184ff", DRV: "#ff5d6c", DLY: "#ff5d6c", IR: "#e9ecf2", NAM: "#e9ecf2", "PRE AMP": "#4bd982", MOD: "#4bd982", CAB: "#ffc23d", RVB: "#ffc23d", CLONE: "#ffc23d", "FX SND": "#ff9440", "FX RTN": "#ff9440", "FX LOOP": "#ff9440" };
const SHORT: Record<string, string> = { "PRE AMP": "PRE", "FX LOOP": "LOOP", "FX SND": "SND", "FX RTN": "RTN" };

// 24 x 24 line icons
const ICON: Record<string, string> = {
  DYN: "M4 20V4M4 20H20M6 18L13 11L20 8", FREQ: "M3 12C5 4 8 4 10 12S15 20 17 12S20 6 21 8", WAH: "M4 19H20M5 15L19 8V12L5 19Z", DRV: "M3 15H6C7 6 9 6 11 6H13C14 6 14 18 16 18H18C20 18 20 15 21 12",
  AMP: "M3 6H21V19H3ZM3 11H21M6 8.5H6.1M9 8.5H9.1M12 8.5H12.1", "PRE AMP": "M3 8H21V16H3ZM7 12H7.1M12 12H12.1M17 12H17.1", CAB: "M4 4H20V20H4ZM7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0M12 12h.1",
  IR: "M3 12H5L7 4L9 20L11 8L13 15L15 10L17 13L19 12H21", EQ: "M6 4V20M12 4V20M18 4V20M4 14H8M10 8H14M16 16H20", MOD: "M3 9C6 3 9 3 12 9S18 15 21 9M3 15C6 9 9 9 12 15S18 21 21 15", DLY: "M5 4V20M10 7V17M15 9V15M20 11V13",
  RVB: "M4 12H4.1M8 8C10 10 10 14 8 16M12 6C15 9 15 15 12 18M16 4C20 8 20 16 16 20", VOL: "M4 18L20 18L20 6Z", CLONE: "M4 4H15V15H4ZM9 9H20V20H9Z", NAM: "M5 7L12 12L19 7M5 17L12 12L19 17M5 7V17M19 7V17",
  "FX SND": "M4 12H18M13 7L18 12L13 17", "FX RTN": "M20 12H6M11 7L6 12L11 17", "FX LOOP": "M6 8H17L14 5M18 16H7L10 19",
};

/** Two lines at most, about 16 characters each */
function wrap(name: string): string[] {
  if (name.length <= 16) return [name];
  const words = name.split(" ");
  const cut = (s: string) => (s.length > 17 ? `${s.slice(0, 16)}…` : s);
  let a = words.shift()!;
  while (words.length && `${a} ${words[0]}`.length <= 16) a += ` ${words.shift()}`;
  return [cut(a), ...(words.length ? [cut(words.join(" "))] : [])];
}

const CW = 112;
const BS = 56;
const HEX = 24;
const EDGE = 56;
const PAD = 8;
const UNDER = 50;
const LOW = 44;
const R = 11;

/** A path with rounded corners through the given points */
function route(...p: [number, number][]): string {
  return p
    .map(([px, py], i) => {
      if (!i) return `M${px} ${py}`;
      if (i === p.length - 1) return `L${px} ${py}`;
      const [ax, ay] = p[i - 1]!;
      const [bx, by] = p[i + 1]!;
      const cut = (ux: number, uy: number) => {
        const d = Math.hypot(ux - px, uy - py);
        const k = Math.min(R, d / 2) / (d || 1);
        return `${px + (ux - px) * k} ${py + (uy - py) * k}`;
      };
      return `L${cut(ax, ay)}Q${px} ${py} ${cut(bx, by)}`;
    })
    .join("");
}

/**
 * The two chains the way the pedal and Hotone's editors draw them: chain A on top, B below, the split and mix nodes on A, and B coming back
 * to the left. The dots under a block say in which scenes it is on. Geometry follows geppo1988/hompero-studio (MIT). Reading only.
 */
const OPEN_KEY = "ampero-chains-open";

export function ChainDiagram({ patch, scene, onSelect }: { patch: Patch; scene: number; onSelect?: (position: number) => void }) {
  const [open, setOpen] = useState(() => typeof localStorage === "undefined" || localStorage.getItem(OPEN_KEY) !== "0");
  const toggle = () => {
    setOpen(!open);
    try {
      localStorage.setItem(OPEN_KEY, open ? "0" : "1");
    } catch {
      /* the choice stays for this session */
    }
  };
  const aliases = useAliases((s) => s.all);
  const routing = useMemo(() => (patch.raw ? readRouting(patch.raw) : null), [patch.raw]);
  const blocks = useMemo(() => chainOf(patch), [patch.order, patch.modules, patch.codes]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!routing) return null;
  const info = analyseRouting(routing);
  const yA = PAD + BS / 2;
  const yM = yA + BS / 2 + UNDER;
  const yB = yM + 14 + BS / 2;
  const W = EDGE * 2 + CW * 7;
  const H = yB + BS / 2 + LOW;
  const x = (col: number) => EDGE + CW * col;
  const gap = (k: number) => x(k) + CW / 2;
  const sp = routing.serial ? null : routing.split;
  const mx = routing.mix;
  const usedA = info.paths.some((p) => p.pos.includes(0));
  const wires: { d: string; used: boolean }[] = [];
  if (routing.serial) wires.push({ d: route([x(0), yA], [x(7), yA], [x(7), yM], [x(0), yM], [x(0), yB], [x(7), yB]), used: usedA });
  else {
    const from = gap(sp ?? 0);
    const to = gap(mx ?? 6);
    const start: [number, number][] = sp === null ? [[x(0), yB]] : [[from, yA], [from, yM], [x(0), yM], [x(0), yB]];
    const end: [number, number][] = mx === null ? [[x(7), yB]] : [[x(7), yB], [x(7), yM], [to, yM], [to, yA]];
    wires.push({ d: route(...start, ...end), used: info.usedB }, { d: `M${x(0)} ${yA}H${x(7)}`, used: usedA });
  }
  const terminal = (io: (typeof routing.in)[number], y: number) => {
    const cx = x(io.out ? 7 : 0);
    const none = io.source === (io.out ? 3 : 6);
    const pts = (w: number) => [[-w, 0], [-w / 2, -w * 0.87], [w / 2, -w * 0.87], [w, 0], [w / 2, w * 0.87], [-w / 2, w * 0.87]].map(([a, b]) => `${cx + a!},${y + b!}`).join(" ");
    return (
      <g key={`${io.out ? "out" : "in"}${io.chain}`} opacity={none ? 0.4 : 1}>
        <polygon points={pts(HEX + 5)} fill="none" stroke="#4b505a" strokeWidth={1} />
        <polygon points={pts(HEX)} fill="#2a2d33" stroke="#9aa0ab" strokeWidth={1.5} />
        <text x={cx} y={y + 4.5} textAnchor="middle" fontSize={11} fontWeight={700} fill="#e9ecf2">
          {io.out ? "OUT" : "IN"}
        </text>
        {!none && (
          <text x={cx} y={y + HEX * 0.87 + 17} textAnchor="middle" fontSize={10} fill="#9aa0ab">
            {ioCaption(io)}
          </text>
        )}
      </g>
    );
  };
  const node = (k: number, label: string) => (
    <g key={label}>
      <circle cx={gap(k)} cy={yA} r={14} fill="none" stroke="#4b505a" strokeWidth={1} />
      <circle cx={gap(k)} cy={yA} r={8} fill="#9aa0ab" />
      <text x={gap(k)} y={yA - 18} textAnchor="middle" fontSize={10} fill="#9aa0ab">
        {label}
      </text>
    </g>
  );
  const toggleButton = (
    <button type="button" onClick={toggle} aria-expanded={open} aria-label={open ? "Hide the chains" : "Show the chains"} title={open ? "Hide the chains" : "Show the chains"} className="grid size-7 shrink-0 place-items-center rounded-full bg-white/10 text-silkscreen-2 hover:bg-white/20">
      {open ? <ChevronUpIcon className="size-4" aria-hidden /> : <ChevronDownIcon className="size-4" aria-hidden />}
    </button>
  );
  if (!open)
    return (
      <section aria-label="Chains" data-testid="chain-diagram" className="glass-float flex shrink-0 items-center gap-3 rounded-xl px-4 py-1.5 text-xs text-silkscreen-2">
        <span className="font-medium">Chains</span>
        <span className="min-w-0 flex-1 truncate text-silkscreen-3">{describeRouting(routing)}</span>
        {toggleButton}
      </section>
    );
  return (
    <section aria-label="Chains" data-testid="chain-diagram" className="glass-float relative shrink-0 overflow-x-auto rounded-xl px-3 py-1.5">
      <div className="absolute top-2 right-2 z-10">{toggleButton}</div>
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Signal chain" className="mx-auto block max-h-52 w-full min-w-[520px]">
        {wires.map((w, i) => (
          <g key={i} opacity={w.used ? 1 : 0.3}>
            <path d={w.d} fill="none" stroke="#6b717d" strokeWidth={3} strokeLinecap="round" />
            {w.used && (
              <path d={w.d} fill="none" stroke="#e9ecf2" strokeWidth={3} strokeLinecap="round" strokeDasharray="1 14">
                <animate attributeName="stroke-dashoffset" from="15" to="0" dur="1s" repeatCount="indefinite" />
              </path>
            )}
          </g>
        ))}
        <text x={14} y={yA + 5} fontSize={14} fontWeight={700} fill="#e9ecf2">
          A
        </text>
        <text x={14} y={yB + 5} fontSize={14} fontWeight={700} fill="#e9ecf2" opacity={info.usedB ? 1 : 0.35}>
          B
        </text>
        {terminal(routing.in[0], yA)}
        {!routing.serial && terminal(routing.out[0], yA)}
        {sp === null && !routing.serial && terminal(routing.in[1], yB)}
        {mx === null && terminal(routing.out[1], yB)}
        {Array.from({ length: 12 }, (_, pos) => {
          const b = blocks.find((c) => c.position === pos);
          const cx = x((pos % 6) + 1);
          const cy = pos < 6 ? yA : yB;
          const unused = !info.paths.some((p) => p.pos.includes(pos));
          if (!b) return <circle key={pos} cx={cx} cy={cy} r={6} fill="#2a2d33" stroke="#4b505a" opacity={unused ? 0.35 : 0.8} />;
          const cat = MODULE_NAMES[b.module] ?? "DYN";
          const colour = COLOURS[cat] ?? "#a9aeb6";
          const on = patch.onoff[scene]?.[b.sid] === 1;
          const name = displayName(b.code, modelByCode(b.code), aliases);
          const k = 32 / 24;
          return (
            <g key={pos} opacity={unused ? 0.35 : 1} style={{ cursor: onSelect ? "pointer" : "default" }} onClick={() => onSelect?.(pos)} role="button" aria-label={`${positionLabel(pos)} ${cat} ${name}, ${on ? "on" : "off"}`}>
              <rect x={cx - BS / 2} y={cy - BS / 2} width={BS} height={BS} rx={10} fill={on ? "#23262c" : "#17181c"} stroke={on ? colour : "#4b505a"} strokeWidth={on ? 2.5 : 1.5} />
              <path d={ICON[cat] ?? ICON.DYN} fill="none" stroke={on ? colour : "#6b717d"} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" transform={`translate(${cx - 12 * k} ${cy - 12 * k}) scale(${k})`} />
              {Array.from({ length: patch.scenes }, (_, i) => (
                <circle key={i} cx={cx + (i - (patch.scenes - 1) / 2) * 10} cy={cy + BS / 2 + 13} r={3} fill={patch.onoff[i]?.[b.sid] === 1 ? colour : "#2a2d33"} stroke={i === scene ? "#fff" : "none"} strokeWidth={1} />
              ))}
              {wrap(name).map((line, i) => (
                <text key={i} x={cx} y={cy + BS / 2 + 30 + 13 * i} textAnchor="middle" fontSize={11} fill={on ? "#e9ecf2" : "#7d838f"}>
                  {line}
                </text>
              ))}
              <title>{`${positionLabel(pos)} · ${SHORT[cat] ?? cat} · ${name}`}</title>
            </g>
          );
        })}
        {sp !== null && node(sp, "Split")}
        {mx !== null && node(mx, "Mix")}
      </svg>
      <p className="px-1 pt-1 text-xs text-silkscreen-2">{describeRouting(routing)}</p>
    </section>
  );
}
