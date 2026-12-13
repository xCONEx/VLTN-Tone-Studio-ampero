import { memo, type CSSProperties } from "react";
import { pictureUrl, type AmperoModel } from "@/ampero/catalog";
import { moduleColor, MODULE_NAMES, NAM, namSlot } from "@/ampero/chain";
import { useModelName } from "@/ampero/names";
import { inkOn, shade, useBodyColor } from "./pedal-art";
import { KnobControl, Switch } from "./AmperoControls";
import { lookOf } from "./pedal-look";

interface GearProps {
  model: AmperoModel | undefined;
  code: number;
  module: number;
  on: boolean;
  values: number[];
  onToggle: (on: boolean) => void;
  onParam: (paramId: number, value: number) => void;
  onPick: () => void;
}

const nameOf = (model: AmperoModel | undefined, code: number) => model?.n ?? `0x${code.toString(16)}`;

/** The model button above a pedal: colour dot, name, chevron. Opens the model picker. */
export function ModelButton({ model, code, module, onPick }: Pick<GearProps, "model" | "code" | "module" | "onPick">) {
  const name = useModelName(code, model);
  return (
    <button type="button" onClick={onPick} aria-label={`Change model: ${name}`} className="flex w-full items-center gap-2 rounded-lg bg-white/5 px-3 py-1.5 text-left text-xs text-silkscreen shadow-[inset_0_0_0_1px_var(--seam)] transition-colors hover:bg-white/10">
      <span className="size-2 shrink-0 rounded-sm" style={{ background: moduleColor(module) }} aria-hidden />
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <span aria-hidden className="text-silkscreen-3">⌄</span>
    </button>
  );
}

/** A capture has no picture of its own: every one is painted the same, so it stands out from the built-in models */
const NAM_PAINT = "#4a3a78";
const screw = "absolute size-[7px] rounded-full bg-[radial-gradient(circle_at_35%_30%,#fff,#8d9097_70%,#55585e)] shadow-[0_1px_1px_rgb(0_0_0/0.5)]";
const jack = "h-2.5 w-7 rounded-t-[4px] bg-[linear-gradient(90deg,#6f727a,#eceef2_35%,#a7aab1_65%,#5d6067)]";

/** A pedal: a painted metal box in the model's own colour, with its jacks and screws, the knobs, the name, the LED and footswitch. */
export function PedalFace({ width, ...g }: GearProps & { width: number }) {
  const picture = useBodyColor(pictureUrl(g.model));
  const nam = g.module === NAM;
  const body = nam ? NAM_PAINT : picture;
  const name = useModelName(g.code, g.model);
  const ink = inkOn(body);
  const { knob: look, trim } = lookOf(g.model?.n ?? name);
  const params = g.model?.p ?? [];
  const cols = params.length <= 1 ? 1 : width < 150 ? 2 : 3;
  const knob = Math.max(30, Math.min(46, Math.floor((width - 24) / cols - 16)));
  const style: CSSProperties = {
    width,
    // Gloss from the upper left over the paint, and darker edges
    background: `linear-gradient(118deg, rgb(255 255 255 / 0.22), rgb(255 255 255 / 0.04) 38%, rgb(0 0 0 / 0.14)), ${body}`,
    boxShadow: `inset 0 2px 0 ${shade(body, 0.35)}, inset 2px 0 0 ${shade(body, 0.18)}, inset -2px 0 0 ${shade(body, -0.25)}, inset 0 -4px 0 ${shade(body, -0.35)}, 0 14px 24px rgb(0 0 0 / 0.5)`,
    filter: g.on ? undefined : "saturate(0.55) brightness(0.78)",
  };
  return (
    <div className="flex flex-col items-stretch gap-2.5" style={{ width }}>
      <ModelButton {...g} />
      <div>
        <div aria-hidden className="flex justify-center gap-6" style={{ filter: style.filter }}>
          <span className={jack} />
          <span className={jack} />
        </div>
        <div className="relative flex flex-col items-center gap-2 rounded-xl px-3 pt-5 pb-4" style={style}>
          {["-left-1.5", "-right-1.5"].map((side) => (
            <span key={side} aria-hidden className={`absolute top-16 h-7 w-1.5 rounded-[2px] bg-[linear-gradient(180deg,#eceef2,#6f727a)] ${side}`} />
          ))}
          {["top-2 left-2", "top-2 right-2", "bottom-2.5 left-2", "bottom-2.5 right-2"].map((at) => (
            <span key={at} aria-hidden className={`${screw} ${at}`} />
          ))}
        {params.length > 0 && (
          <div className="grid w-full justify-items-center gap-x-1 gap-y-2.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {params.map((k) => (
              <KnobControl key={k.id} knob={k} value={g.values[k.id]} onChange={(v) => g.onParam(k.id, v)} size={knob} ink={ink} look={look} />
            ))}
          </div>
        )}
        {trim === 1 && <span aria-hidden className="-mx-3 h-[9px] self-stretch opacity-35" style={{ background: `repeating-linear-gradient(180deg, ${ink} 0 1.5px, transparent 1.5px 3.75px)` }} />}
        {nam && <span className="mt-1 rounded bg-[#facc15] px-3 py-0.5 text-sm font-extrabold tracking-[0.2em] text-black">NAM</span>}
        {/* The name, large, as it is printed on a real box */}
        <div className={`mt-1 w-full text-center ${trim === 2 ? "rounded-md border px-0 py-1.5" : ""}`} style={{ color: ink, borderColor: `${ink}66` }}>
          <h3 className={`text-[17px] leading-[1.05] font-extrabold tracking-tight text-balance uppercase ${trim === 0 ? "italic" : ""}`}>{name}</h3>
          <p className="mt-1 truncate border-t border-current/30 pt-0.5 text-[10px] font-medium tracking-[0.14em] uppercase opacity-75">{nam ? `Slot ${namSlot(g.code)}` : g.model?.c || MODULE_NAMES[g.module]}</p>
        </div>
        <span aria-hidden className={`mt-1 size-2.5 rounded-full shadow-[0_0_0_2px_rgb(0_0_0/0.35)] ${g.on ? "bg-[radial-gradient(circle_at_35%_30%,#ffd0d0,#ff2d2d_60%)] shadow-[0_0_8px_2px_rgb(255_60_60/0.75)]" : "bg-black/40"}`} />
        {/* Footswitch: the hex nut, then the chrome cap */}
        <span className="grid size-14 place-items-center bg-[linear-gradient(150deg,#e8eaee,#7c7f87)] [clip-path:polygon(25%_4%,75%_4%,100%_50%,75%_96%,25%_96%,0_50%)]">
          <button type="button" onClick={() => g.onToggle(!g.on)} aria-label={`${nameOf(g.model, g.code)} footswitch`} className="size-10 rounded-full bg-[radial-gradient(circle_at_36%_30%,#fff,#c6c9cf_45%,#6f727a)] shadow-[0_3px_4px_rgb(0_0_0/0.5),inset_0_0_0_1px_rgb(0_0_0/0.25)] active:translate-y-px" />
        </span>
        </div>
      </div>
      <div className="self-center">
        <Switch label={`${MODULE_NAMES[g.module]} ${g.on ? "on" : "off"}`} on={g.on} onChange={g.onToggle} />
      </div>
    </div>
  );
}

/** An amp head: diamond-plate grille with the name plate on top, a brushed panel with the knobs' places underneath (the knobs themselves live in the strip below). */
export function AmpHead({ width, ...g }: GearProps & { width: number }) {
  const body = useBodyColor(pictureUrl(g.model));
  const name = useModelName(g.code, g.model);
  const params = (g.model?.p ?? []).filter((k) => k.t === 0).slice(0, 7);
  return (
    <div className="flex flex-col items-stretch gap-2.5" style={{ width }}>
      <ModelButton {...g} />
      <div className="rounded-lg bg-[#121214] p-1.5 shadow-[0_14px_28px_rgb(0_0_0/0.55),inset_0_0_0_1.5px_rgb(255_255_255/0.08)]" style={{ filter: g.on ? undefined : "saturate(0.5) brightness(0.75)" }}>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-md p-4" style={{ background: `repeating-linear-gradient(45deg, ${shade(body, 0.1)} 0 6px, ${shade(body, -0.12)} 6px 12px)` }}>
          <span className="h-14 rounded bg-[repeating-linear-gradient(90deg,#0b0b0c_0_4px,#2a2a2d_4px_6px)] shadow-[inset_0_0_0_2px_rgb(0_0_0/0.6)]" />
          <span className="rounded-md bg-black px-4 py-2 text-center text-sm font-semibold text-white shadow-[0_0_0_1px_rgb(255_255_255/0.2)]">{name}</span>
          <span className="h-14 rounded bg-[repeating-linear-gradient(90deg,#0b0b0c_0_4px,#2a2a2d_4px_6px)] shadow-[inset_0_0_0_2px_rgb(0_0_0/0.6)]" />
        </div>
        <div className="mt-1.5 flex items-center justify-around rounded-md bg-[linear-gradient(180deg,#e4e5e8,#a9acb2)] px-4 py-3 text-[10px] font-medium text-neutral-700">
          {params.map((k) => {
            const turn = (g.values[k.id] - k.min) / ((k.max - k.min) || 1);
            return (
              <span key={k.id} className="flex flex-col items-center gap-1">
                <span className="relative size-7 rounded-full bg-[radial-gradient(circle_at_35%_30%,#fafafa,#8e9198)] shadow-[0_2px_3px_rgb(0_0_0/0.4)]">
                  <span className="absolute top-1/2 left-1/2 h-3 w-0.5 origin-bottom rounded bg-neutral-900" style={{ transform: `translate(-50%,-100%) rotate(${-135 + turn * 270}deg)` }} />
                </span>
                {k.n}
              </span>
            );
          })}
        </div>
      </div>
      <div className="self-center">
        <Switch label={`${MODULE_NAMES[g.module]} ${g.on ? "on" : "off"}`} on={g.on} onChange={g.onToggle} />
      </div>
    </div>
  );
}

/** A cabinet: grille cloth with the speakers (1, 2 or 4 by the model's name) and a name plate. Also used for an IR. */
export function CabBox({ width, ...g }: GearProps & { width: number }) {
  const name = useModelName(g.code, g.model);
  const speakers = /4\s?x/i.test(name) ? 4 : /2\s?x/i.test(name) ? 2 : /1\s?x/i.test(name) ? 1 : g.module === 7 ? 1 : 4;
  const cone = "rounded-full bg-[radial-gradient(circle_at_40%_35%,#2c2c2f,#0d0d0e_70%)] shadow-[inset_0_0_0_2px_rgb(255_255_255/0.05),inset_0_0_14px_rgb(0_0_0/0.8)]";
  return (
    <div className="flex flex-col items-stretch gap-2.5" style={{ width }}>
      <ModelButton {...g} />
      <div className="relative rounded-md bg-[#17171a] p-3 shadow-[0_14px_28px_rgb(0_0_0/0.55),inset_0_0_0_2px_rgb(255_255_255/0.07)]" style={{ filter: g.on ? undefined : "saturate(0.5) brightness(0.75)" }}>
        <div className={`grid aspect-[1.05] place-items-center gap-3 rounded bg-[repeating-linear-gradient(0deg,#101012_0_2px,#18181b_2px_4px)] p-5 ${speakers === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
          {Array.from({ length: speakers }, (_, i) => (
            <span key={i} className={`${cone} ${speakers === 1 ? "size-4/5" : speakers === 2 ? "size-[88%]" : "size-[90%]"} aspect-square`} />
          ))}
        </div>
        <span className="absolute bottom-1 left-1/2 -translate-x-1/2 rounded bg-[linear-gradient(180deg,#e9eaee,#a5a8af)] px-3 py-0.5 text-[11px] font-semibold whitespace-nowrap text-neutral-800">{name}</span>
      </div>
      <div className="self-center">
        <Switch label={`${MODULE_NAMES[g.module]} ${g.on ? "on" : "off"}`} on={g.on} onChange={g.onToggle} />
      </div>
    </div>
  );
}

/** A small coloured pedal for the chain strip. */
export const MiniPedal = memo(function MiniPedal({ model, module, on }: { model: AmperoModel | undefined; module: number; on: boolean }) {
  const picture = useBodyColor(pictureUrl(model));
  const body = module === NAM ? NAM_PAINT : picture;
  const wide = module === 4 || module === 5;
  return (
    <span aria-hidden className={`relative inline-block rounded-md ${wide ? "h-6 w-10" : module === 6 || module === 7 ? "h-9 w-9" : "h-10 w-7"}`} style={{ background: `linear-gradient(160deg, ${shade(body, 0.12)}, ${shade(body, -0.25)})`, boxShadow: `inset 0 0 0 1px ${shade(body, -0.45)}`, opacity: on ? 1 : 0.4 }}>
      {!wide && module !== 6 && module !== 7 && <span className="absolute bottom-1 left-1/2 size-2 -translate-x-1/2 rounded-full bg-neutral-300" />}
    </span>
  );
});
