import { useMemo } from "react";
import { modelByCode } from "@/ampero/catalog";
import { MODULE_NAMES } from "@/ampero/chain";
import { readControls } from "@/ampero/lib/stage.mjs";
import { positionName } from "@/ampero/lib/patch.mjs";
import type { Patch } from "@/ampero/lib/protocol.mjs";
import { cn } from "@/lib/utils";

/** What a target (position, parameter) of a quick knob or an expression pedal points at, in words */
function targetText(patch: Patch, pos: number, param: number): string | null {
  if (pos === 12) return "Patch volume";
  if (pos === 13) return "Tempo";
  if (pos > 11) return null;
  const sid = patch.order[pos];
  if (sid === undefined || patch.modules[sid] === 0xff) return null;
  const model = modelByCode(patch.codes[sid]!);
  const knob = model?.p.find((k) => k.id === param)?.n ?? `parameter ${param + 1}`;
  return `${positionName(pos)} ${model?.n ?? MODULE_NAMES[patch.modules[sid]!]} · ${knob}`;
}

/** The whole patch on one page: which blocks are on in which scene, what each footswitch does, and what the knobs and pedals move. */
export function PatchOverview({ patch, scene }: { patch: Patch; scene: number }) {
  const controls = useMemo(() => (patch.raw ? readControls(patch.raw) : null), [patch.raw]);
  const blocks = patch.order.map((sid, pos) => ({ sid, pos })).filter(({ sid }) => patch.modules[sid] !== 0xff);
  const scenes = Array.from({ length: patch.scenes }, (_, n) => n);
  const usedFs = controls?.footswitches.map((f, i) => ({ f, i })).filter(({ f }) => f.code !== 255) ?? [];
  const quick = controls?.quick.map((k, i) => ({ text: targetText(patch, k.pos, k.param), i })).filter((k) => k.text) ?? [];
  const exp = controls?.exp.map((e, i) => ({ i, rows: e.targets.map((t) => targetText(patch, t.pos, t.param)).filter((t): t is string => !!t) })).filter((e) => e.rows.length) ?? [];
  return (
    <section aria-label="Patch overview" data-testid="patch-overview" className="glass-float grid shrink-0 gap-x-8 gap-y-4 rounded-xl p-4 text-xs md:grid-cols-[auto_1fr]">
      <div>
        <h2 className="mb-2 text-sm font-semibold">Blocks by scene</h2>
        <table className="border-separate border-spacing-x-2 border-spacing-y-1">
          <thead>
            <tr className="text-silkscreen-3">
              <th className="text-left font-normal">Block</th>
              {scenes.map((n) => (
                <th key={n} className={cn("font-normal", n === scene && "text-silkscreen")}>
                  {patch.sceneNames[n]?.trim() || n + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {blocks.map(({ sid, pos }) => (
              <tr key={sid}>
                <td className="whitespace-nowrap">
                  <span className="text-silkscreen-3">{positionName(pos)}</span> {modelByCode(patch.codes[sid]!)?.n ?? MODULE_NAMES[patch.modules[sid]!]}
                </td>
                {scenes.map((n) => (
                  <td key={n} className="text-center">
                    <span aria-label={patch.onoff[n]?.[sid] === 1 ? "on" : "off"} className={cn("inline-block size-2.5 rounded-full", patch.onoff[n]?.[sid] === 1 ? "bg-led-on" : "bg-white/15")} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid content-start gap-4">
        {controls && (
          <>
            <div>
              <h2 className="mb-2 text-sm font-semibold">Footswitches</h2>
              {usedFs.length === 0 && <p className="text-silkscreen-3">None set.</p>}
              <ul className="grid gap-1">
                {usedFs.map(({ f, i }) => (
                  <li key={i}>
                    <b>FS{i + 1}</b> {f.name}
                    {f.positions.length > 0 && <span className="text-silkscreen-3"> · {f.positions.map(positionName).join(", ")}</span>}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="mb-2 text-sm font-semibold">Quick knobs</h2>
              {quick.length === 0 && <p className="text-silkscreen-3">None set.</p>}
              <ul className="grid gap-1">
                {quick.map((k) => (
                  <li key={k.i}>
                    <b>{k.i + 1}</b> {k.text}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="mb-2 text-sm font-semibold">Expression</h2>
              {exp.length === 0 && <p className="text-silkscreen-3">None set.</p>}
              <ul className="grid gap-1">
                {exp.map((e) => (
                  <li key={e.i}>
                    <b>EXP {e.i + 1}</b> {e.rows.join(" · ")}
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
