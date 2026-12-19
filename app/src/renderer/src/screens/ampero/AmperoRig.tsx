import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { catalogSource, modelByCode, pictureUrl, searchModels } from "@/ampero/catalog";
import { displayName, useAliases, useModelName } from "@/ampero/names";
import { infoOf, infoText } from "@/ampero/info";
import { checkScene } from "@/ampero/checks";
import { LevelBar } from "./LevelBar";
import { PatchOverview } from "./PatchOverview";
import { ChainDiagram } from "./ChainDiagram";
import { FootswitchActions } from "./FootswitchActions";
import { BotLoader } from "./BotLoader";
import { ModelPicker } from "./ModelPicker";
import { PatchSettings } from "./PatchSettings";
import { ampOf, chainOf, moduleColor, MODULE_NAMES, type ChainGroup, type ChainSlot } from "@/ampero/chain";
import { useShallow } from "zustand/react/shallow";
import { useAmpero, useAmperoModel } from "@/state/ampero";
import { AMPERO_ZOOM, useAmperoZoom } from "@/state/ampero-zoom";
import { ZoomBar } from "@/screens/rig/ZoomBar";
import { AmpHead, CabBox, PedalFace } from "./AmperoGear";
import { MiniPedal } from "./MiniPedal";
import { ChainEditor } from "./ChainEditor";
import { ToneCreator } from "./ToneCreator";
import { KnobControl } from "./AmperoControls";

const GROUPS: { id: ChainGroup; label: string; hint: string }[] = [
  { id: "before", label: "Before the amp", hint: "Pedals in front of the amp." },
  { id: "amp", label: "Amp & cab", hint: "Pre amp, amp, cab and IR." },
  { id: "after", label: "After the amp", hint: "EQ, modulation, delay and reverb." },
];

/** The Hotone Ampero II rig, laid out like the original: patch title, the chain in three parts, the pedals of the chosen part on a board, and the amp strip. */
export function AmperoRig() {
  const s = useAmpero(useShallow((st) => ({ status: st.status, patch: st.patch, current: st.current, scene: st.scene, edited: st.edited, saving: st.saving, loading: st.loading, swapping: st.swapping, locked: st.sceneLocked, canUndo: st.canUndo, canRedo: st.canRedo, undo: st.undo, redo: st.redo, name: st.current === null ? "" : (st.names[st.current]?.trim() ?? ""), setScene: st.setScene, discard: st.discard, save: st.save })));
  // Ctrl/Cmd+Z undoes the last knob, volume or block change, with Shift it redoes; not while typing in a field
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(input|textarea|select)$/i.test(el.tagName) && (el as HTMLInputElement).type !== "range")) return;
      e.preventDefault();
      const st = useAmpero.getState();
      if (e.shiftKey) void st.redo();
      else void st.undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const [group, setGroup] = useState<ChainGroup>("before");
  const [overview, setOverview] = useState(false);
  const [chains, setChains] = useState(true);
  const [actions, setActions] = useState(false);
  const notes = useMemo(() => (s.patch ? checkScene(s.patch, s.scene) : []), [s.patch, s.scene]);
  const zoom = useAmperoZoom((z) => z.zoom);
  const setZoom = useAmperoZoom((z) => z.setZoom);
  const [picking, setPicking] = useState<number | null>(null);
  const [settings, setSettings] = useState(false);
  const [arranging, setArranging] = useState(false);
  const [creating, setCreating] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const boardWidth = useElementWidth(boardRef);
  // The chain is worked out again only when the layout changes (order, modules, models), not on every knob step.
  const chainKey = s.patch ? `${s.patch.order}|${s.patch.modules}|${s.patch.codes}` : "";
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const chain = useMemo(() => (s.patch ? chainOf(s.patch) : []), [chainKey]);
  const pickBlock = useCallback((position: number) => setPicking(position), []);
  const available = GROUPS.filter((g) => chain.some((c) => c.group === g.id));

  useEffect(() => {
    if (chain.length && !chain.some((c) => c.group === group)) setGroup(available[0]?.id ?? "before");
  }, [chain, group, available]);

  if (s.status !== "ready" || !s.patch || s.current === null) return <NotReady />;
  const patch = s.patch;
  const slots = chain.filter((c) => c.group === group);
  const amp = ampOf(patch);
  const onOf = (slot: ChainSlot) => patch.onoff[s.scene][slot.sid] === 1;

  return (
    <main className="flex h-full min-h-0 flex-col gap-3 px-7 pb-3 text-sm" data-testid="ampero-rig">
      <header className="flex flex-wrap items-start gap-4">
        <div className="min-w-0">
          <h1 className="flex items-baseline gap-3 truncate text-[28px] leading-tight font-medium">
            <span className="text-silkscreen-3">{String(s.current + 1).padStart(3, "0")}</span>
            <span className="truncate">{(s.loading ? s.name : patch.name) || "(no name)"}</span>
          </h1>
          <p className="flex items-center gap-2 text-xs text-silkscreen-3">
            <span className={`size-1.5 rounded-full ${s.edited ? "bg-led-warn" : "bg-led-off"}`} aria-hidden />
            {s.locked ? "The pedal is in a scene this patch does not have: choose one of the scenes shown to edit" : s.loading ? "Reading the patch…" : s.swapping ? "Changing the model…" : s.edited ? "Unsaved changes" : "No unsaved changes"}
            <span className="mx-2">·</span>
            Scene
            <span className="flex gap-1" role="group" aria-label="Scene">
              {Array.from({ length: patch.scenes }, (_, n) => n).map((n) => (
                <button key={n} type="button" aria-pressed={s.scene === n} onClick={() => s.setScene(n)} className={`rounded-pill px-2.5 py-0.5 ${s.scene === n ? "bg-white text-black" : "bg-white/8 text-silkscreen-2 hover:bg-white/15"}`}>
                  {patch.sceneNames[n] || n + 1}
                </button>
              ))}
            </span>
          </p>
        </div>
        <ModelSearch />
        <div className="ml-auto flex items-center gap-2">
          <button type="button" aria-pressed={settings} onClick={() => { setPicking(null); setArranging(false); setCreating(false); setSettings(!settings); }} className="rounded-pill bg-white/10 px-3 py-1.5 hover:bg-white/20">
            Patch settings
          </button>
          <button type="button" aria-pressed={arranging} title="Change the order of the pedals" onClick={() => { setPicking(null); setSettings(false); setCreating(false); setArranging(!arranging); }} className="rounded-pill bg-white/10 px-3 py-1.5 hover:bg-white/20 aria-pressed:bg-white/25">
            Edit chain
          </button>
          <button type="button" aria-pressed={creating} title="A ready patch with three scenes, in an empty slot" onClick={() => { setPicking(null); setSettings(false); setArranging(false); setCreating(!creating); }} className="rounded-pill bg-white/10 px-3 py-1.5 hover:bg-white/20 aria-pressed:bg-white/25">
            Create tone
          </button>
          <button type="button" aria-pressed={actions} onClick={() => setActions(!actions)} className="rounded-pill bg-white/10 px-3 py-1.5 hover:bg-white/20 aria-pressed:bg-white/25">
            Actions
          </button>
          <button type="button" aria-pressed={chains} onClick={() => setChains(!chains)} className="rounded-pill bg-white/10 px-3 py-1.5 hover:bg-white/20 aria-pressed:bg-white/25">
            Chains
          </button>
          <button type="button" aria-pressed={overview} onClick={() => setOverview(!overview)} className="rounded-pill bg-white/10 px-3 py-1.5 hover:bg-white/20 aria-pressed:bg-white/25">
            Overview
          </button>
          <button type="button" title="Undo (Ctrl/Cmd+Z)" disabled={!s.canUndo || s.saving || s.loading || s.swapping || s.locked} onClick={() => void s.undo()} className="rounded-pill px-3 py-1.5 text-silkscreen-3 enabled:hover:text-silkscreen disabled:opacity-40">
            Undo
          </button>
          <button type="button" title="Redo (Shift+Ctrl/Cmd+Z)" disabled={!s.canRedo || s.saving || s.loading || s.swapping || s.locked} onClick={() => void s.redo()} className="rounded-pill px-3 py-1.5 text-silkscreen-3 enabled:hover:text-silkscreen disabled:opacity-40">
            Redo
          </button>
          <button type="button" disabled={!s.edited || s.saving || s.loading || s.swapping} onClick={() => void s.discard()} className="rounded-pill px-3 py-1.5 text-silkscreen-3 enabled:hover:text-silkscreen disabled:opacity-40">
            Discard
          </button>
          <button type="button" disabled={!s.edited || s.saving || s.loading || s.swapping || s.locked} onClick={() => void s.save()} className="rounded-pill bg-white px-4 py-2 font-semibold text-black disabled:opacity-50">
            {s.saving ? "Saving…" : `Save to slot ${s.current + 1}`}
          </button>
        </div>
      </header>

      {notes.length > 0 && (
        <ul aria-label="Checks" className="flex shrink-0 flex-wrap gap-2 text-xs" data-testid="patch-checks">
          {notes.map((n) => (
            <li key={n.text} className={`rounded-pill px-3 py-1 ${n.level === "bad" ? "bg-led-fault/20 text-red-200" : n.level === "warn" ? "bg-led-warn/20 text-amber-200" : "bg-white/10 text-silkscreen-2"}`}>
              {n.text}
            </li>
          ))}
        </ul>
      )}
      {chains && <ChainDiagram patch={patch} scene={s.scene} onSelect={(position) => { const g = chain.find((c) => c.position === position)?.group; if (g) setGroup(g); }} />}
      {overview && <PatchOverview patch={patch} scene={s.scene} />}
      {actions && <FootswitchActions />}
      <nav aria-label="Signal chain" aria-busy={s.loading} className="glass-float flex shrink-0 items-center justify-center gap-6 rounded-xl px-6 py-2.5">
        {GROUPS.map((g) => {
          const members = chain.filter((c) => c.group === g.id);
          if (!members.length) return null;
          return (
            <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => setGroup(g.id)} className={`flex flex-col items-center gap-1.5 rounded-xl px-3 py-2 ${group === g.id ? "bg-white/10 ring-1 ring-white/70" : "hover:bg-white/5"}`}>
              <span className="text-[11px] text-silkscreen-2">{g.label}</span>
              <span className="flex items-end gap-1.5">
                {members.map((m) => (
                  <span key={m.position} className="flex flex-col items-center gap-0.5" title={displayName(m.code, modelByCode(m.code), useAliases.getState().all)}>
                    <MiniPedal model={modelByCode(m.code)} module={m.module} on={onOf(m)} />
                    <span className={`text-[9px] font-medium tracking-wide ${onOf(m) ? "text-silkscreen-3" : "text-silkscreen-4"}`}>{MODULE_NAMES[m.module]}</span>
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </nav>

      <section
        aria-label={GROUPS.find((g) => g.id === group)?.label}
        aria-busy={s.loading || s.swapping}
        inert={!creating && (s.loading || s.locked || (s.swapping && picking === null && !settings))}
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-[var(--board)] shadow-[inset_0_0_0_1px_var(--seam)]"
      >
        {creating ? (
          <ToneCreator onClose={() => setCreating(false)} />
        ) : settings ? (
          <PatchSettings onClose={() => setSettings(false)} />
        ) : arranging ? (
          <ChainEditor key={s.current} onClose={() => setArranging(false)} />
        ) : picking !== null ? (
          <ModelPicker position={picking} onClose={() => setPicking(null)} />
        ) : (
          <>
            <p className="m-4 mb-0 shrink-0 text-xs text-silkscreen-3">
              <b className="mr-2 text-sm font-medium text-silkscreen">{GROUPS.find((g) => g.id === group)?.label}</b>
              {GROUPS.find((g) => g.id === group)?.hint} Drag a knob to turn it. Click a pedal's name to change its model. The switch turns it on or off.
            </p>
            <div ref={boardRef} className="min-h-0 flex-1 overflow-auto pr-16 pl-6" data-testid="board" onWheel={(e) => {
              if (e.ctrlKey) setZoom(zoom + (e.deltaY < 0 ? AMPERO_ZOOM.step : -AMPERO_ZOOM.step));
            }}>
              <ol className="mx-auto flex w-max items-start py-4" style={{ zoom }}>
                {slots.map((slot, i) => (
                  <Fragment key={slot.position}>
                    {i > 0 && <Cable color={moduleColor(slots[i - 1].module)} />}
                    <li>
                      <Block slot={slot} width={blockWidth(group, slots.length, boardWidth)} onPick={pickBlock} />
                    </li>
                  </Fragment>
                ))}
              </ol>
            </div>
            <ZoomBar className="absolute top-1/2 right-3 -translate-y-1/2" own={{ zoom, setZoom, ...AMPERO_ZOOM }} />
          </>
        )}
      </section>

      <LevelBar />

      <AmpStrip amp={amp} />
      {!catalogSource && <p className="text-xs text-silkscreen-3">Model names and pictures are missing. Run <code>node scripts/ampero-catalog-from-editor.mjs</code> in the app folder, with Hotone's editor installed.</p>}
    </main>
  );
}

function NotReady() {
  const model = useAmperoModel();
  const status = useAmpero((s) => s.status);
  const error = useAmpero((s) => s.error);
  const connect = useAmpero((s) => s.connect);
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <BotLoader busy={status === "connecting" || status === "reading"} />
      <h1 className="text-2xl font-semibold">{model}</h1>
      <p className="max-w-md text-silkscreen-3">
        {status === "connecting" || status === "reading" ? "Reading the pedal…" : error ?? "Plug the pedal in by USB and close Hotone's editor. Tone Studio connects by itself."}
      </p>
      {status !== "connecting" && status !== "reading" && (
        <button type="button" onClick={() => void connect()} className="rounded-pill bg-white px-4 py-2 font-semibold text-black">
          Connect now
        </button>
      )}
    </main>
  );
}

/** The width a block is drawn at: every block of the open group fits the board at 100%, as on the original board. */
function blockWidth(group: ChainGroup, count: number, boardWidth: number): number {
  if (group === "amp") return Math.max(300, Math.min(560, Math.floor((boardWidth - 200) / Math.max(1, count)) - 20));
  const room = (boardWidth || 1200) - 24 - 56 - Math.max(0, count - 1) * 54;
  return Math.max(124, Math.min(250, Math.floor(room / Math.max(1, count))));
}

function useElementWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setW(el.clientWidth);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

/** One block of the chain drawn as what it is: a pedal, an amp head, or a cab. */
const Block = memo(function Block({ slot, width, onPick }: { slot: ChainSlot; width: number; onPick: (position: number) => void }) {
  // Only this block's own numbers are watched, so turning a knob redraws one block, not the board.
  const values = useAmpero((s) => s.patch!.params[s.scene][slot.sid]);
  const on = useAmpero((s) => s.patch!.onoff[s.scene][slot.sid] === 1);
  const setBlock = useAmpero((s) => s.setBlock);
  const setParam = useAmpero((s) => s.setParam);
  const model = modelByCode(slot.code);
  const props = {
    model,
    code: slot.code,
    module: slot.module,
    on,
    values,
    onToggle: (next: boolean) => setBlock(slot.position, next),
    onParam: (id: number, v: number) => setParam(slot.sid, id, v),
    onPick: () => onPick(slot.position),
    width,
  };
  if (slot.module === 4 || slot.module === 5) return <AmpHead {...props} />;
  if (slot.module === 6 || slot.module === 7) return <CabBox {...props} />;
  return <PedalFace {...props} />;
});

/** The amp's controls in a silver strip along the bottom, as on the original. */
function AmpStrip({ amp }: { amp: ReturnType<typeof ampOf> }) {
  const patch = useAmpero((s) => s.patch)!;
  const scene = useAmpero((s) => s.scene);
  const setParam = useAmpero((s) => s.setParam);
  const name = useModelName(amp?.slot.code ?? 0, amp?.model);
  if (!amp) return null;
  const { slot, model } = amp;
  const url = pictureUrl(model);
  const values = patch.params[scene][slot.sid];
  return (
    <section aria-label="Amp" className="shrink-0 rounded-xl bg-[var(--board)] p-3 shadow-[inset_0_0_0_1px_var(--seam)]">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div className="flex items-center gap-3">
          {url && <img src={url} alt="" draggable={false} className="h-14 object-contain" />}
          <div>
            <p className="text-xs text-silkscreen-3">{model?.c || "Amp"}</p>
            <h2 className="text-xl font-medium">{name}</h2>
          </div>
        </div>
        <div className="flex flex-1 flex-wrap items-end justify-center gap-x-3 gap-y-2">
          {(model?.p ?? []).map((k) => (
            <KnobControl key={k.id} knob={k} value={values[k.id]} onChange={(v) => setParam(slot.sid, k.id, v)} size={46} />
          ))}
        </div>
      </div>
    </section>
  );
}


/** A patch cable between two pedals, in the colour of the pedal it leaves, with steel plugs like the original board. */
function Cable({ color }: { color: string }) {
  const d = "M7 8C 16 30, 38 30, 47 8";
  return (
    <svg width="54" height="40" viewBox="0 0 54 40" aria-hidden className="mt-40 shrink-0 self-start overflow-visible">
      <path d={d} transform="translate(0 4)" fill="none" stroke="#000" strokeOpacity={0.35} strokeWidth={4.2} strokeLinecap="round" />
      <path d={d} fill="none" stroke={color} strokeWidth={3.6} strokeLinecap="round" />
      <path d={d} transform="translate(0 -0.9)" fill="none" stroke="#fff" strokeOpacity={0.28} strokeWidth={1} strokeLinecap="round" />
      <rect x="0" y="4" width="8" height="8" rx="2" fill="#b9bcc2" stroke="#7d8087" />
      <rect x="46" y="4" width="8" height="8" rx="2" fill="#b9bcc2" stroke="#7d8087" />
    </svg>
  );
}

/**
 * Find a model by name or kind ("blackface", "delay", "tweed") among all the Ampero's models, and put it on the block of the same kind in
 * this patch. The change is live on the pedal and is saved only when you press Save. A kind the patch has no block for is not added: that
 * is not built yet.
 */
function ModelSearch() {
  const patch = useAmpero((s) => s.patch);
  const setModel = useAmpero((s) => s.setModel);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const aliases = useAliases((s) => s.all);
  const results = useMemo(() => searchModels(query, aliases), [query, aliases]);
  if (!patch) return null;
  const chain = chainOf(patch);
  return (
    <div className="relative min-w-[16rem] max-w-md flex-1">
      <input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        placeholder="Find an amp, pedal or effect…"
        aria-label="Find a model"
        className="w-full rounded-pill border bg-background/60 px-4 py-2"
      />
      {open && query.trim() && (
        <div role="listbox" aria-label="Models found" className="glass-float absolute top-full right-0 left-0 z-30 mt-1 max-h-[26rem] overflow-auto rounded-xl p-1 shadow-2xl">
          {results.length === 0 && <p className="p-3 text-silkscreen-3">{catalogSource ? "No model found." : "The model list is missing."}</p>}
          {results.map(({ code, model }) => {
            const blocks = chain.filter((c) => c.module === model.m);
            const url = pictureUrl(model);
            return (
              <div key={code} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-white/5">
                {url ? <img src={url} alt="" loading="lazy" draggable={false} className="h-10 w-10 shrink-0 object-contain" /> : <span className="size-10 shrink-0 rounded" style={{ background: moduleColor(model.m) }} />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{displayName(code, model, aliases)}</span>
                  <span className="block truncate text-xs text-silkscreen-3">
                    {MODULE_NAMES[model.m]} · {model.c}
                  </span>
                  {(infoOf(model.n)?.about || model.d) && <span className="block truncate text-xs text-silkscreen-2" title={infoText(model.n)}>{infoOf(model.n)?.about || model.d}</span>}
                </span>
                {blocks.length === 0 ? (
                  <span className="text-xs text-silkscreen-3">no {MODULE_NAMES[model.m]} block</span>
                ) : (
                  blocks.map((b) => (
                    <button
                      key={b.position}
                      type="button"
                      disabled={b.code === code}
                      onClick={() => {
                        void setModel(b.position, code);
                        setOpen(false);
                      }}
                      className="shrink-0 rounded-pill bg-white px-3 py-1 text-xs font-semibold text-black disabled:opacity-40"
                      title={`Replace ${modelByCode(b.code)?.n ?? "the model"} in position ${b.position + 1}`}
                    >
                      {b.code === code ? "In use" : blocks.length > 1 ? `Use in ${b.position + 1}` : "Use"}
                    </button>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
