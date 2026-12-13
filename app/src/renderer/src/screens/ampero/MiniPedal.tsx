// The small drawing of a block: in the chain strip and in the chain editor. A stompbox, an amp head or a cabinet in the model's colour.
import { memo, useId } from "react";
import { pictureUrl, type AmperoModel } from "@/ampero/catalog";
import { moduleColor, MODULE_NAMES, NAM } from "@/ampero/chain";
import { NAM_PAINT, shade, useBodyColor } from "./pedal-art";
import { lookOf } from "./pedal-look";

export const MiniPedal = memo(function MiniPedal({ model, module, on, scale = 1 }: { model: AmperoModel | undefined; module: number; on: boolean; scale?: number }) {
  const picture = useBodyColor(pictureUrl(model));
  const body = module === NAM ? NAM_PAINT : picture;
  const id = useId();
  const { knob } = lookOf(model?.n ?? MODULE_NAMES[module] ?? "");
  const amp = module === 4 || module === 5;
  const cab = module === 6 || module === 7;
  const width = amp ? 52 : cab ? 40 : 32;
  const led = on ? "#ff4d4d" : "#1b1b1e";
  const paint = (x: number, y: number, w: number, h: number, r: number) => (
    <>
      <rect x={x} y={y + 1.5} width={w} height={h} rx={r} fill={shade(body, -0.45)} />
      <rect x={x} y={y} width={w} height={h} rx={r} fill={body} />
      <rect x={x} y={y} width={w} height={h} rx={r} fill={`url(#${id})`} />
    </>
  );
  return (
    <svg aria-hidden width={width * scale} height={46 * scale} viewBox={`0 0 ${width} 46`} className="shrink-0 drop-shadow-[0_3px_3px_rgb(0_0_0/0.5)]" style={{ opacity: on ? 1 : 0.42 }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.3" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.25" />
        </linearGradient>
      </defs>
      {amp ? (
        <>
          <path d="M20 14V11.5Q20 10 22 10H30Q32 10 32 11.5V14" fill="none" stroke="#6b6e75" strokeWidth="1.5" />
          {paint(1, 13, 50, 26, 3.5)}
          <rect x="4" y="16" width="44" height="11" rx="1.5" fill="#101013" />
          <rect x="17" y="19.5" width="18" height="4" rx="1" fill={moduleColor(module)} />
          <rect x="4" y="29" width="44" height="7" rx="1.5" fill="#d7d9de" />
          {[11, 18, 25, 32, 39].map((x) => (
            <circle key={x} cx={x} cy="32.5" r="2.1" fill="#2a2b2f" />
          ))}
          <circle cx="45" cy="32.5" r="1.4" fill={led} />
        </>
      ) : cab ? (
        <>
          {paint(1, 7, 38, 36, 3.5)}
          <rect x="4" y="10" width="32" height="26" rx="1.5" fill="#111114" />
          <circle cx="20" cy="23" r="10.5" fill="#26262b" stroke="#000" />
          <circle cx="20" cy="23" r="3.2" fill="#6d7077" />
          <rect x="13" y="37.5" width="14" height="3.4" rx="1" fill="#d7d9de" />
        </>
      ) : (
        <>
          <rect x="7" y="0.5" width="6" height="5" rx="1" fill="#b9bcc3" />
          <rect x="19" y="0.5" width="6" height="5" rx="1" fill="#b9bcc3" />
          {paint(1, 4, 30, 39, 4.5)}
          {[10, 22].map((x) => (
            <g key={x}>
              <circle cx={x} cy="12.5" r="4" fill={knob.skirt} />
              <circle cx={x} cy="12.5" r="2.8" fill={knob.cap[0]} />
              <path d={`M${x} 12.5V9`} stroke={knob.mark} strokeWidth="1.1" strokeLinecap="round" />
            </g>
          ))}
          <rect x="6" y="20" width="20" height="5" rx="1.2" fill={moduleColor(module)} />
          <circle cx="16" cy="29" r="1.7" fill={led} />
          {on && <circle cx="16" cy="29" r="3.4" fill={led} opacity="0.3" />}
          <circle cx="16" cy="36.5" r="4.4" fill="#c9ccd2" stroke="#6b6e75" />
          <circle cx="15" cy="35.3" r="1.4" fill="#fff" opacity="0.8" />
        </>
      )}
    </svg>
  );
});
