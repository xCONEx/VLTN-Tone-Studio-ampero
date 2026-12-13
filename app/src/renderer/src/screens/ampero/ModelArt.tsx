// A drawing of a model as a real piece of gear for the catalog: a stompbox, an amp head or a speaker cabinet. Our own artwork; only the
// paint colour is taken from the model's own picture.
import { memo, useId } from "react";
import { pictureUrl, type AmperoModel } from "@/ampero/catalog";
import { inkOn, shade, useBodyColor } from "./pedal-art";

const MODULE = { amp: 4, preAmp: 5, cab: 6, ir: 7 };

/** A small number that stays the same for a name: it chooses knob style and trim, so neighbours do not look alike */
const hash = (text: string) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** The name on one or two lines, with the letter size that fits `width` */
function lines(name: string, width: number, max: number) {
  const words = name.split(" ");
  let out = [name];
  if (name.length > 10 && words.length > 1) {
    let cut = 1;
    while (cut < words.length - 1 && words.slice(0, cut + 1).join(" ").length <= name.length / 2) cut++;
    out = [words.slice(0, cut).join(" "), words.slice(cut).join(" ")];
  }
  const longest = Math.max(...out.map((l) => l.length), 1);
  return { out, size: Math.min(max, width / (longest * 0.74)) };
}

const KNOBS = [
  { skirt: "#111113", cap: ["#4a4a50", "#0c0c0e"], mark: "#ffffff" },
  { skirt: "#70737b", cap: ["#ffffff", "#8d9097"], mark: "#141416" },
  { skirt: "#b9ae93", cap: ["#fffaea", "#d8cba9"], mark: "#2a2418" },
];

export const ModelArt = memo(function ModelArt({ model, name }: { model: AmperoModel; name: string }) {
  const body = useBodyColor(pictureUrl(model));
  const id = useId();
  const ink = inkOn(body);
  const seed = hash(model.n);
  const knob = KNOBS[seed % KNOBS.length];
  const controls = model.p.filter((p) => p.t === 0).slice(0, 6);
  const turn = (p: AmperoModel["p"][number]) => -135 + ((p.def - p.min) / (p.max - p.min || 1)) * 270;

  const drawKnob = (x: number, y: number, r: number, angle: number, label: string, labelInk: string) => (
    <g key={`${x},${y}`}>
      <circle cx={x + 0.6} cy={y + 1.8} r={r + 0.8} fill="#000" opacity="0.4" />
      <circle cx={x} cy={y} r={r} fill={knob.skirt} />
      <circle cx={x} cy={y} r={r * 0.78} fill={`url(#${id}k)`} />
      <line x1={x} y1={y} x2={x} y2={y - r * 0.9} stroke={knob.mark} strokeWidth={r * 0.2} strokeLinecap="round" transform={`rotate(${angle} ${x} ${y})`} />
      {label && (
        <text x={x} y={y + r + 5} textAnchor="middle" fontSize="4.2" fontWeight="600" fill={labelInk} opacity="0.85">
          {label.slice(0, 7).toUpperCase()}
        </text>
      )}
    </g>
  );

  const defs = (
    <defs>
      <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0.32" />
        <stop offset="0.42" stopColor="#fff" stopOpacity="0.02" />
        <stop offset="1" stopColor="#000" stopOpacity="0.28" />
      </linearGradient>
      <radialGradient id={`${id}k`} cx="35%" cy="28%" r="85%">
        <stop offset="0" stopColor={knob.cap[0]} />
        <stop offset="1" stopColor={knob.cap[1]} />
      </radialGradient>
      <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#6c6f77" />
        <stop offset="0.35" stopColor="#f2f3f6" />
        <stop offset="1" stopColor="#62656c" />
      </linearGradient>
    </defs>
  );

  const svg = "size-full drop-shadow-[0_6px_6px_rgb(0_0_0/0.55)]";

  if (model.m === MODULE.cab || model.m === MODULE.ir) {
    const speakers = /4\s?x/i.test(model.n) ? 4 : /2\s?x/i.test(model.n) ? 2 : /1\s?x/i.test(model.n) || model.m === MODULE.ir ? 1 : 4;
    const at = speakers === 1 ? [[50, 56, 32]] : speakers === 2 ? [[29, 56, 20], [71, 56, 20]] : [[31, 37, 19], [69, 37, 19], [31, 75, 19], [69, 75, 19]];
    const plate = lines(name, 66, 7);
    return (
      <svg viewBox="0 0 100 120" className={svg} aria-hidden>
        {defs}
        <rect x="4" y="10" width="92" height="104" rx="6" fill={shade(body, -0.45)} />
        <rect x="4" y="10" width="92" height="104" rx="6" fill={`url(#${id}g)`} />
        <rect x="9" y="15" width="82" height="82" rx="2" fill="#121215" />
        {at.map(([x, y, r]) => (
          <g key={`${x},${y}`}>
            <circle cx={x} cy={y} r={r} fill="#232327" stroke="#000" strokeWidth="1.5" />
            <circle cx={x} cy={y} r={r * 0.72} fill="#18181b" />
            <circle cx={x} cy={y} r={r * 0.3} fill={`url(#${id}m)`} opacity="0.35" />
          </g>
        ))}
        {Array.from({ length: 27 }, (_, i) => (
          <line key={i} x1="9" x2="91" y1={16 + i * 3} y2={16 + i * 3} stroke="#fff" strokeOpacity="0.07" />
        ))}
        <rect x="14" y="100" width="72" height="11" rx="2" fill={`url(#${id}m)`} />
        <text x="50" y="108" textAnchor="middle" fontSize={Math.min(plate.size, 7)} fontWeight="700" fill="#1b1b1e">{name.slice(0, 22)}</text>
      </svg>
    );
  }

  if (model.m === MODULE.amp || model.m === MODULE.preAmp) {
    const plate = lines(name, 52, 9);
    return (
      <svg viewBox="0 0 100 120" className={svg} aria-hidden>
        {defs}
        <path d="M36 30V27Q36 23 40 23H60Q64 23 64 27V30" fill="none" stroke="#1a1a1d" strokeWidth="4" />
        <rect x="2" y="29" width="96" height="70" rx="6" fill={shade(body, -0.3)} />
        <rect x="2" y="29" width="96" height="70" rx="6" fill={`url(#${id}g)`} />
        <rect x="7" y="34" width="86" height="36" rx="2" fill="#141417" />
        {Array.from({ length: 22 }, (_, i) => (
          <line key={i} x1={9 + i * 4} x2={9 + i * 4} y1="36" y2="68" stroke="#fff" strokeOpacity="0.09" strokeWidth="1.6" />
        ))}
        <rect x="21" y="43" width="58" height="18" rx="2.5" fill={body} stroke={`url(#${id}m)`} strokeWidth="1.2" />
        {plate.out.map((l, i) => (
          <text key={l} x="50" y={plate.out.length === 1 ? 55 : 50.5 + i * 7.5} textAnchor="middle" fontSize={Math.min(plate.size, plate.out.length === 1 ? 9 : 7)} fontWeight="800" fontStyle="italic" fill={ink}>{l}</text>
        ))}
        <rect x="7" y="74" width="86" height="19" rx="2" fill={`url(#${id}m)`} />
        {controls.map((p, i) => drawKnob(50 + (i - (controls.length - 1) / 2) * 13.5, 82, 4.6, turn(p), "", "#1b1b1e"))}
        <rect x="10" y="99" width="9" height="4" rx="1" fill="#0c0c0e" />
        <rect x="81" y="99" width="9" height="4" rx="1" fill="#0c0c0e" />
      </svg>
    );
  }

  const rows = controls.length > 3 ? [controls.slice(0, Math.ceil(controls.length / 2)), controls.slice(Math.ceil(controls.length / 2))] : [controls];
  const r = rows.length === 2 ? 7.2 : controls.length === 3 ? 8.4 : 10;
  const split = lines(name, 66, 13);
  const title = { out: split.out, size: Math.min(split.size, split.out.length === 1 ? 13 : 10.5) };
  const trim = seed % 3;
  return (
    <svg viewBox="0 0 100 120" className={svg} aria-hidden>
      {defs}
      {[31, 57].map((x) => (
        <rect key={x} x={x} y="1" width="12" height="9" rx="2" fill={`url(#${id}m)`} />
      ))}
      {[0, 94].map((x) => (
        <rect key={x} x={x} y="44" width="6" height="13" rx="1.5" fill={`url(#${id}m)`} />
      ))}
      <rect x="13" y="7" width="74" height="111" rx="7" fill={shade(body, -0.4)} />
      <rect x="13" y="7" width="74" height="108" rx="7" fill={body} />
      <rect x="13" y="7" width="74" height="108" rx="7" fill={`url(#${id}g)`} />
      <rect x="14" y="8" width="72" height="106" rx="6" fill="none" stroke="#fff" strokeOpacity="0.22" />
      {trim === 1 && [0, 1, 2].map((i) => <rect key={i} x="13" y={(rows.length === 2 ? 48.5 : 42) + i * 2.6} width="74" height="1.2" fill={ink} opacity={0.45 - i * 0.12} />)}
      {trim === 2 && <rect x="18" y="59.5" width="64" height="20.5" rx="3" fill="none" stroke={ink} strokeOpacity="0.4" />}
      {[[18, 12], [82, 12], [18, 110], [82, 110]].map(([x, y]) => (
        <g key={`${x},${y}`}>
          <circle cx={x} cy={y} r="2.2" fill={`url(#${id}m)`} />
          <path d={`M${x - 1.3} ${y}H${x + 1.3}`} stroke="#44464d" strokeWidth="0.6" />
        </g>
      ))}
      {rows.map((row, y) => row.map((p, i) => drawKnob(50 + (i - (row.length - 1) / 2) * (row.length === 3 ? 22 : 28), 21 + y * 23 + (rows.length === 1 ? 4 : 0), r, turn(p), p.n, ink)))}
      {title.out.map((l, i) => (
        <text key={l} x="50" y={(title.out.length === 1 ? 72 : 67) + i * (title.size + 0.5)} textAnchor="middle" fontSize={title.size} fontWeight="800" fontStyle={trim === 0 ? "italic" : "normal"} letterSpacing="-0.3" fill={ink}>
          {l.toUpperCase()}
        </text>
      ))}
      <circle cx="50" cy="84" r="2.6" fill="#ff3b3b" />
      <circle cx="50" cy="84" r="5" fill="#ff3b3b" opacity="0.25" />
      <path d="M40 100L45 91.5H55L60 100L55 108.5H45Z" fill={`url(#${id}m)`} />
      <circle cx="50" cy="101.2" r="6.6" fill="#000" opacity="0.35" />
      <circle cx="50" cy="100" r="6.6" fill={`url(#${id}m)`} stroke="#55585f" strokeWidth="0.8" />
      <circle cx="48.5" cy="98.2" r="2.4" fill="#fff" opacity="0.55" />
    </svg>
  );
});
