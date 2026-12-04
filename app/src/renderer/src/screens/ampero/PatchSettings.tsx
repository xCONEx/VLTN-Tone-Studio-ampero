// The parts of a patch beyond its knobs: the chain, the footswitches, the quick knobs, the expression pedals and the routing. Changes are
// made on a draft of the stored patch and written to the slot in one go with the editor's import command (copy kept, read back).
import { useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { modelByCode, modelsOfModule } from "@/ampero/catalog";
import { moduleColor, MODULE_NAMES } from "@/ampero/chain";
import { presetOfDump, presetProblem } from "@/ampero/lib/files.mjs";
import * as patch from "@/ampero/lib/patch.mjs";
import { displayName, useAliases } from "@/ampero/names";
import { useAmpero } from "@/state/ampero";

const TABS = ["Chain", "Footswitches", "Quick knobs", "Expression", "Routing"] as const;
type Tab = (typeof TABS)[number];

const field = "rounded-md border bg-background/60 px-2 py-1 disabled:opacity-40";
const small = "rounded-md bg-white/8 px-2 py-1 text-xs enabled:hover:bg-white/15 disabled:opacity-30";
const Option = ({ value, children }: { value: string | number; children: React.ReactNode }) => <option value={value} className="bg-neutral-900">{children}</option>;

export function PatchSettings({ onClose }: { onClose: () => void }) {
  const s = useAmpero(useShallow((st) => ({ current: st.current, patch: st.patch, edited: st.edited, busy: st.scanning || st.saving || st.loading || st.swapping || st.sceneLocked })));
  const [result, setResult] = useState<string | null>(null);
  if (s.current === null || !s.patch?.raw) return null;
  const preset = presetOfDump(s.patch.raw);
  const problem = presetProblem(preset);
  return (
    <div role="dialog" aria-label="Patch settings" className="flex min-h-0 flex-1 flex-col gap-3 p-4">
      <header className="flex items-center gap-3">
        <h2 className="text-base font-medium">Patch settings</h2>
        <span className="text-xs text-led-warn">experimental</span>
        <span role="status" className="text-xs text-silkscreen-2">{result}</span>
        <span className="flex-1" />
        <button type="button" onClick={onClose} className="rounded-md bg-white px-4 py-1.5 font-medium text-black">Close</button>
      </header>
      {problem ? (
        <p className="text-led-warn">{problem}</p>
      ) : s.edited ? (
        <p className="text-silkscreen-2">Save or discard the changes made on the board first: these settings rewrite the stored patch.</p>
      ) : (
        <Draft key={`${s.current}:${hash(preset)}`} slot={s.current} stored={preset} busy={s.busy} onResult={setResult} />
      )}
    </div>
  );
}

const hash = (b: Uint8Array) => b.reduce((h, v) => (Math.imul(h, 31) + v) | 0, 0);

function Draft({ slot, stored, busy, onResult }: { slot: number; stored: Uint8Array; busy: boolean; onResult: (t: string | null) => void }) {
  const [draft, setDraft] = useState(stored);
  const [tab, setTab] = useState<Tab>("Chain");
  const [error, setError] = useState<string | null>(null);
  const importPreset = useAmpero((st) => st.importPreset);
  const changed = useMemo(() => hash(draft) !== hash(stored), [draft, stored]);
  /** Apply an edit to the draft; a refused one says why and changes nothing */
  const edit = (make: (p: Uint8Array) => Uint8Array) => {
    try {
      setDraft(make(draft));
      setError(null);
      onResult(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const write = async () => {
    if (!confirm(`Rewrite slot ${slot + 1} with these settings?\n\nExperimental: not yet tested on this pedal. A copy of the patch is kept in Device › Backups.`)) return;
    await importPreset(slot, draft);
    onResult(useAmpero.getState().notice?.text ?? "Nothing was written.");
  };
  return (
    <>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Part">
        {TABS.map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)} className={`rounded-md px-3 py-1 text-xs ${tab === t ? "bg-white text-black" : "bg-white/8 text-silkscreen-2 hover:bg-white/15"}`}>{t}</button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {tab === "Chain" && <Chain draft={draft} edit={edit} />}
        {tab === "Footswitches" && <Footswitches draft={draft} edit={edit} />}
        {tab === "Quick knobs" && <QuickKnobs draft={draft} edit={edit} />}
        {tab === "Expression" && <Expression draft={draft} edit={edit} />}
        {tab === "Routing" && <Routing draft={draft} edit={edit} />}
      </div>
      <footer className="flex items-center gap-3 text-xs">
        {error ? <span role="alert" className="text-led-warn">{error}</span> : <span className="text-silkscreen-3">{changed ? "Not written yet" : "As stored on the pedal"}</span>}
        <span className="flex-1" />
        <button type="button" disabled={!changed} onClick={() => { setDraft(stored); setError(null); }} className="rounded-md px-3 py-1.5 text-silkscreen-2 disabled:opacity-40">Undo all</button>
        <button type="button" disabled={!changed || busy} onClick={() => void write()} className="rounded-md bg-white px-4 py-1.5 font-medium text-black disabled:opacity-40">Write to the patch</button>
      </footer>
    </>
  );
}

interface PartProps {
  draft: Uint8Array;
  edit: (make: (p: Uint8Array) => Uint8Array) => void;
}

function useBlockName() {
  const aliases = useAliases((a) => a.all);
  return (b: patch.Block) => (b.module === patch.NONE ? "empty" : displayName(b.code, modelByCode(b.code), aliases));
}

function Chain({ draft, edit }: PartProps) {
  const blocks = patch.chainBlocks(draft);
  const name = useBlockName();
  const [adding, setAdding] = useState<number | null>(null);
  const [module, setModule] = useState("");
  const [code, setCode] = useState("");
  const models = module === "" ? [] : modelsOfModule(Number(module));
  const add = () => {
    const found = models.find((m) => String(m.code) === code);
    if (adding === null || !found) return;
    edit((p) => patch.addBlock(p, adding, Number(module), found.code, found.model.p));
    setAdding(null);
  };
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-silkscreen-3">Moving a block changes its place in the signal. Footswitch, quick knob and expression assignments stay on the position, as on the pedal. A pedal has a limit of processing power: add one block at a time.</p>
      {[0, 6].map((first) => (
        <ol key={first} aria-label={`Row ${first ? "B" : "A"}`} className="grid grid-cols-6 gap-2">
          {blocks.slice(first, first + 6).map((b) => (
            <li key={b.pos} className="flex min-w-0 flex-col gap-1.5 rounded-lg bg-white/5 p-2" style={b.module === patch.NONE ? undefined : { boxShadow: `inset 0 2px 0 ${moduleColor(b.module)}` }}>
              <span className="flex justify-between text-[11px] text-silkscreen-3"><b>{patch.positionName(b.pos)}</b>{b.module === patch.NONE ? "" : MODULE_NAMES[b.module]}</span>
              <span className={`truncate text-xs ${b.module === patch.NONE ? "text-silkscreen-4" : "font-medium"}`} title={name(b)}>{name(b)}</span>
              <span className="flex gap-1">
                <button type="button" aria-label={`Move ${patch.positionName(b.pos)} left`} disabled={b.pos === 0 || b.module === patch.NONE} onClick={() => edit((p) => patch.moveBlock(p, b.pos, b.pos - 1))} className={small}>‹</button>
                <button type="button" aria-label={`Move ${patch.positionName(b.pos)} right`} disabled={b.pos === 11 || b.module === patch.NONE} onClick={() => edit((p) => patch.moveBlock(p, b.pos, b.pos + 1))} className={small}>›</button>
                {b.module === patch.NONE ? (
                  <button type="button" onClick={() => { setAdding(b.pos); setModule(""); setCode(""); }} className={`${small} flex-1`}>Add</button>
                ) : (
                  <button type="button" onClick={() => edit((p) => patch.removeBlock(p, b.pos))} className={`${small} flex-1`}>Remove</button>
                )}
              </span>
            </li>
          ))}
        </ol>
      ))}
      {adding !== null && (
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <span>New block at {patch.positionName(adding)}</span>
          <select value={module} onChange={(e) => { setModule(e.target.value); setCode(""); }} aria-label="Kind of block" className={field}>
            <Option value="">Kind…</Option>
            {MODULE_NAMES.map((n, m) => (patch.addableModule(m) && modelsOfModule(m).length ? <Option key={n} value={m}>{n}</Option> : null))}
          </select>
          <select value={code} onChange={(e) => setCode(e.target.value)} aria-label="Model" className={`${field} w-64`}>
            <Option value="">Model…</Option>
            {models.map((m) => <Option key={m.code} value={m.code}>{m.model.n}</Option>)}
          </select>
          <button type="submit" disabled={code === ""} className={small}>Add it</button>
          <button type="button" onClick={() => setAdding(null)} className={small}>Cancel</button>
        </form>
      )}
    </div>
  );
}

function Footswitches({ draft, edit }: PartProps) {
  const blocks = patch.chainBlocks(draft);
  const name = useBlockName();
  return (
    <div className="grid grid-cols-3 gap-4">
      {patch.footswitches(draft).map((f, fs) => {
        const own = f.code === patch.FS_OWN[fs];
        const known = own || patch.FS_FIXED.some(([c]) => c === f.code);
        return (
          <fieldset key={fs} className="flex flex-col gap-2">
            <legend className="mb-1 text-xs font-semibold">Footswitch {fs + 1}</legend>
            <select value={f.code} onChange={(e) => edit((p) => patch.setFootswitch(p, fs, Number(e.target.value)))} aria-label={`Footswitch ${fs + 1} function`} className={field}>
              <Option value={patch.FS_OWN[fs]}>Switch blocks</Option>
              {patch.FS_FIXED.map(([c, label]) => <Option key={c} value={c}>{label}</Option>)}
              {!known && <Option value={f.code}>Current function ({f.code})</Option>}
            </select>
            <ul className={`flex flex-col gap-0.5 ${own ? "" : "opacity-40"}`}>
              {blocks.filter((b) => b.module !== patch.NONE).map((b) => (
                <li key={b.pos}>
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" disabled={!own} checked={f.positions[b.pos]} onChange={(e) => edit((p) => patch.setFootswitchBlock(p, fs, b.pos, e.target.checked))} />
                    <b className="w-6 text-silkscreen-3">{patch.positionName(b.pos)}</b>
                    <span className="truncate">{name(b)}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        );
      })}
    </div>
  );
}

/** "pos:param" of everything a knob or pedal can move in this patch */
function useTargets(draft: Uint8Array) {
  const name = useBlockName();
  const list = [{ value: `${patch.NONE}:${patch.NONE}`, label: "Off" }, { value: `${patch.TARGET_VOLUME}:0`, label: "Patch volume" }, { value: `${patch.TARGET_TEMPO}:0`, label: "Patch tempo" }];
  for (const b of patch.chainBlocks(draft)) if (b.module !== patch.NONE) for (const k of modelByCode(b.code)?.p ?? []) list.push({ value: `${b.pos}:${k.id}`, label: `${patch.positionName(b.pos)} ${name(b)}: ${k.n}` });
  return list;
}

const targetValue = (pos: number, param: number) => (pos === patch.NONE ? `${patch.NONE}:${patch.NONE}` : pos >= patch.BLOCKS ? `${pos}:0` : `${pos}:${param}`);

function TargetSelect({ label, value, list, onChange }: { label: string; value: string; list: { value: string; label: string }[]; onChange: (pos: number, param: number) => void }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => { const [pos, param] = e.target.value.split(":").map(Number); onChange(pos, param); }} className={`${field} min-w-0 flex-1`}>
      {!list.some((t) => t.value === value) && <Option value={value}>Current target</Option>}
      {list.map((t) => <Option key={t.value} value={t.value}>{t.label}</Option>)}
    </select>
  );
}

function QuickKnobs({ draft, edit }: PartProps) {
  const list = useTargets(draft);
  return (
    <ul className="flex max-w-2xl flex-col gap-2">
      {patch.quickKnobs(draft).map((q, k) => (
        <li key={k} className="flex items-center gap-3">
          <span className="w-24">Quick knob {k + 1}</span>
          <TargetSelect label={`Quick knob ${k + 1}`} value={targetValue(q.pos, q.param)} list={list} onChange={(pos, param) => edit((p) => patch.setQuickKnob(p, k, pos, param))} />
        </li>
      ))}
    </ul>
  );
}

function Expression({ draft, edit }: PartProps) {
  const list = useTargets(draft);
  return (
    <div className="flex flex-col gap-4">
      {[0, 1].map((exp) => (
        <fieldset key={exp} className="flex flex-col gap-1.5">
          <legend className="mb-1 text-xs font-semibold">Expression pedal {exp + 1}</legend>
          {[0, 1, 2, 3].map((t) => {
            const x = patch.expTarget(draft, exp, t);
            const label = `Pedal ${exp + 1} target ${t + 1}`;
            const set = (next: Partial<patch.ExpTarget>) => edit((p) => patch.setExpTarget(p, exp, t, { ...x, ...next }));
            const off = x.pos === patch.NONE;
            return (
              <div key={t} className="flex items-center gap-2">
                <span className="w-4 text-xs text-silkscreen-3">{t + 1}</span>
                <TargetSelect label={label} value={targetValue(x.pos, x.param)} list={list} onChange={(pos, param) => { const [min, max] = patch.defaultRange(pos); set({ pos, param, min, max, curve: 0 }); }} />
                <input type="number" aria-label={`${label}: from`} disabled={off} value={off ? "" : x.min} onChange={(e) => set({ min: Number(e.target.value) })} className={`${field} w-20`} />
                <input type="number" aria-label={`${label}: to`} disabled={off} value={off ? "" : x.max} onChange={(e) => set({ max: Number(e.target.value) })} className={`${field} w-20`} />
                <select aria-label={`${label}: curve`} disabled={off} value={off ? 0 : x.curve} onChange={(e) => set({ curve: Number(e.target.value) })} className={`${field} w-20`}>
                  {patch.CURVES.map((c, i) => <Option key={c} value={i}>{c}</Option>)}
                </select>
              </div>
            );
          })}
        </fieldset>
      ))}
    </div>
  );
}

function Routing({ draft, edit }: PartProps) {
  const chain = patch.templateOf(draft);
  const at = patch.nodes(draft);
  const place = (k: number) => (k === 6 ? "after A6" : `before A${k + 1}`);
  const node = (label: string, value: number | null, set: (v: number) => void) =>
    value !== null && (
      <label className="flex items-center gap-2">
        <span>{label}</span>
        <select value={value} onChange={(e) => set(Number(e.target.value))} aria-label={label} className={field}>
          {[0, 1, 2, 3, 4, 5, 6].map((k) => <Option key={k} value={k}>{place(k)}</Option>)}
        </select>
      </label>
    );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2">
          <span>Chain</span>
          <select value={chain} onChange={(e) => edit((p) => patch.setTemplate(p, Number(e.target.value)))} aria-label="Chain" className={field}>
            {chain < 0 && <Option value={-1}>Custom</Option>}
            {patch.TEMPLATES.map((t, i) => <Option key={t.name} value={i}>{t.name}</Option>)}
          </select>
        </label>
        {node("Split", at.split, (v) => edit((p) => patch.setNodes(p, v, at.mix)))}
        {node("Mix", at.mix, (v) => edit((p) => patch.setNodes(p, at.split, v)))}
      </div>
      <div className="grid grid-cols-2 gap-4">
        {[false, true].map((out) =>
          [0, 1].map((c) => {
            const x = patch.io(draft, out, c);
            const title = `${out ? "Output" : "Input"} ${c ? "B" : "A"}`;
            const names = out ? patch.OUT_TARGETS : patch.IN_SOURCES;
            return (
              <fieldset key={title} className="flex items-center gap-2">
                <legend className="text-xs font-semibold">{title}</legend>
                <select value={x.source} onChange={(e) => edit((p) => patch.setIoSource(p, out, c, Number(e.target.value)))} aria-label={title} className={`${field} w-40`}>
                  {!patch.ioSources(out, c).includes(x.source) && <Option value={x.source}>Current ({x.source})</Option>}
                  {patch.ioSources(out, c).map((v) => <Option key={v} value={v}>{names[v]}</Option>)}
                </select>
                {x.level !== null && (
                  <label className="flex items-center gap-1 text-xs">
                    <input type="number" min={-61} max={20} value={Math.round(x.level)} onChange={(e) => edit((p) => patch.setIoLevel(p, out, c, Number(e.target.value)))} aria-label={`${title} level`} className={`${field} w-20`} />
                    dB
                  </label>
                )}
              </fieldset>
            );
          }),
        )}
      </div>
    </div>
  );
}
