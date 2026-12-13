// Every model of a block's module, to put on the pedal with one click: as pictures or as a list, cut into the editor's kinds, searchable by
// name, by the user's own name for a loaded IR or Sound Clone, and by the patches that use it.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LayoutGridIcon, ListIcon, PencilIcon, XIcon } from "lucide-react";
import { modelsOfModule, pictureUrl } from "@/ampero/catalog";
import { moduleColor, MODULE_NAMES } from "@/ampero/chain";
import { ALIAS_MAX, canName, displayName, useAliases } from "@/ampero/names";
import { findModels, type Found } from "@/ampero/search";
import { useAmpero, type PatchSummary } from "@/state/ampero";
import { ModelArt } from "./ModelArt";

type View = "grid" | "list";
const VIEW_KEY = "ampero.pickerView.v1";

function storedView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

/** code -> "003 Name" of every patch known to use it */
function usage(summaries: Record<number, PatchSummary>): Map<number, string[]> {
  const map = new Map<number, string[]>();
  for (const [slot, s] of Object.entries(summaries)) {
    s.modules.forEach((module, i) => {
      if (module === 0xff || s.codes[i] === undefined) return;
      const list = map.get(s.codes[i] >>> 0) ?? [];
      const label = `${String(Number(slot) + 1).padStart(3, "0")} ${s.name.trim()}`;
      if (!list.includes(label)) list.push(label);
      map.set(s.codes[i] >>> 0, list);
    });
  }
  return map;
}

export function ModelPicker({ position, onClose }: { position: number; onClose: () => void }) {
  const patch = useAmpero((s) => s.patch)!;
  const summaries = useAmpero((s) => s.summaries);
  const swapping = useAmpero((s) => s.swapping);
  const setModel = useAmpero((s) => s.setModel);
  const aliases = useAliases((s) => s.all);
  const sid = patch.order[position];
  const module = patch.modules[sid];
  const current = patch.codes[sid] >>> 0;
  const [first] = useState(current);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<string | null>(null);
  const [view, setView] = useState<View>(storedView);
  const all = useMemo(() => modelsOfModule(module), [module]);
  const kinds = useMemo(() => [...new Set(all.map((f) => f.model.c))], [all]);
  const used = useMemo(() => usage(summaries), [summaries]);
  const found = useMemo(() => findModels(kind ? all.filter((f) => f.model.c === kind) : all, query, aliases, (f) => used.get(f.code)?.join(" ") ?? ""), [all, kind, query, aliases, used]);
  // Searching shows the best matches first; browsing is cut into the editor's kinds.
  const sections = useMemo(() => (query.trim() ? [{ title: "Results", items: found }] : kinds.map((title) => ({ title, items: found.filter((f) => f.model.c === title) })).filter((s) => s.items.length)), [found, kinds, query]);
  // Open on the model the block has now, wherever it is in the list.
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "center" });
  }, [view]);
  const pick = useCallback((code: number) => void setModel(position, code), [setModel, position]);
  const choose = (next: View) => {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      /* not remembered */
    }
  };
  const chip = (on: boolean) => `rounded-md px-2.5 py-1 text-xs ${on ? "bg-white text-black" : "bg-white/6 text-silkscreen-2 hover:bg-white/12"}`;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-4" role="dialog" aria-label={`Choose a ${MODULE_NAMES[module]} model`} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <header className="flex flex-wrap items-center gap-3">
        <span className="size-2.5 rounded-sm" style={{ background: moduleColor(module) }} aria-hidden />
        <h2 className="text-base font-medium">
          {MODULE_NAMES[module]} <span className="ml-1 text-xs font-normal text-silkscreen-3">{found.length} of {all.length}</span>
        </h2>
        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && found[0] && pick(found[0].code)} placeholder="Search name, number, gear or patch" aria-label="Find a model" className="ml-auto w-72 rounded-md border bg-background/60 px-3 py-1.5" />
        <span className="flex gap-0.5 rounded-md bg-white/6 p-0.5" role="group" aria-label="View">
          <button type="button" aria-label="Show as pictures" aria-pressed={view === "grid"} onClick={() => choose("grid")} className={`rounded p-1.5 ${view === "grid" ? "bg-white/18" : "text-silkscreen-3"}`}><LayoutGridIcon className="size-4" aria-hidden /></button>
          <button type="button" aria-label="Show as a list" aria-pressed={view === "list"} onClick={() => choose("list")} className={`rounded p-1.5 ${view === "list" ? "bg-white/18" : "text-silkscreen-3"}`}><ListIcon className="size-4" aria-hidden /></button>
        </span>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1.5 text-silkscreen-3 hover:text-silkscreen"><XIcon className="size-4" aria-hidden /></button>
      </header>
      {kinds.length > 1 && (
        <div className="flex flex-wrap gap-1" role="group" aria-label="Kind">
          <button type="button" aria-pressed={kind === null} onClick={() => setKind(null)} className={chip(kind === null)}>All</button>
          {kinds.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>{k}</button>
          ))}
        </div>
      )}
      <div ref={listRef} className="min-h-0 flex-1 overflow-auto pr-1">
        {found.length === 0 && <p className="p-4 text-silkscreen-3">{all.length ? "Nothing matches" : "The model list is missing"}</p>}
        {sections.map((s) => (
          <section key={s.title} aria-label={s.title} className="mb-4">
            <h3 className="sticky top-0 z-10 flex gap-2 bg-[var(--board)] py-1.5 text-xs font-medium text-silkscreen-2">{s.title}<span className="text-silkscreen-4">{s.items.length}</span></h3>
            <ul className={view === "grid" ? "grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-3" : "flex flex-col gap-px"}>
              {s.items.map((f) => (
                <Item key={f.code} found={f} view={view} on={f.code === current} name={displayName(f.code, f.model, aliases)} used={used.get(f.code)} onPick={pick} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <footer className="flex items-center gap-3 text-xs text-silkscreen-3">
        <span role="status">{swapping ? "Sending to the pedal…" : "Click to hear it. Nothing is saved until you press Save"}</span>
        <span className="flex-1" />
        <button type="button" disabled={current === first >>> 0} onClick={() => pick(first)} className="rounded-md px-3 py-1.5 text-silkscreen-2 enabled:hover:text-silkscreen disabled:opacity-40">Revert</button>
        <button type="button" onClick={onClose} className="rounded-md bg-white px-4 py-1.5 font-medium text-black">Done</button>
      </footer>
    </div>
  );
}

interface ItemProps {
  found: Found;
  view: View;
  on: boolean;
  name: string;
  used: string[] | undefined;
  onPick(code: number): void;
}

const usedText = (used: string[]) => `${used[0]}${used.length > 1 ? ` +${used.length - 1}` : ""}`;

const Item = memo(function Item({ found: { code, model }, view, on, name, used, onPick }: ItemProps) {
  const rename = useAliases((s) => s.rename);
  const [editing, setEditing] = useState(false);
  const url = pictureUrl(model);
  const nameable = canName(model);
  const own = name !== model.n;
  const mark = <span aria-hidden className="grid size-full place-items-center rounded-md bg-white/5 text-sm font-medium text-silkscreen-3">{model.n.match(/\d+$/)?.[0] ?? model.n.slice(0, 2)}</span>;
  const picture = url ? <img src={url} alt="" loading="lazy" decoding="async" draggable={false} className="size-full object-contain" /> : mark;
  const field = (
    <input
      autoFocus
      defaultValue={own ? name : ""}
      maxLength={ALIAS_MAX}
      placeholder={`Name for ${model.n}`}
      aria-label={`Name for ${model.n}`}
      onBlur={(e) => {
        rename(code, e.target.value);
        setEditing(false);
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setEditing(false);
      }}
      className="w-full rounded-md border bg-background px-2 py-1 text-xs"
    />
  );
  const pencil = nameable && !editing && (
    <button type="button" aria-label={`Name ${model.n}`} title="Give it your own name" onClick={() => setEditing(true)} className={`rounded p-1 text-silkscreen-3 hover:bg-white/10 hover:text-silkscreen ${view === "grid" ? "absolute top-1 right-1" : ""}`}>
      <PencilIcon className="size-3.5" aria-hidden />
    </button>
  );
  const sub = [own ? model.n : model.d, used && `in ${usedText(used)}`].filter(Boolean).join(" · ");
  if (view === "list")
    return (
      <li className={`flex items-center gap-2 rounded-md pr-1 [content-visibility:auto] [contain-intrinsic-size:auto_40px] ${on ? "bg-white/12 shadow-[inset_2px_0_0_var(--accent-stage)]" : "hover:bg-white/5"}`}>
        <button type="button" aria-pressed={on} onClick={() => onPick(code)} className="flex h-10 min-w-0 flex-1 items-center gap-3 px-2 text-left">
          <span className="size-8 shrink-0">{picture}</span>
          <span className="w-56 shrink-0 truncate font-medium">{name}</span>
          <span className="min-w-0 flex-1 truncate text-xs text-silkscreen-3" title={used?.join("\n")}>{sub}</span>
        </button>
        {editing && <span className="w-56">{field}</span>}
        {pencil}
      </li>
    );
  return (
    <li className={`relative flex flex-col rounded-lg [content-visibility:auto] [contain-intrinsic-size:auto_270px] ${on ? "bg-white/12 shadow-[inset_0_0_0_2px_var(--accent-stage)]" : "bg-[#141416] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.07)] hover:bg-white/8"}`}>
      <button type="button" aria-pressed={on} onClick={() => onPick(code)} title={used?.join("\n")} className="flex flex-1 flex-col p-2.5 text-left">
        <span className="block aspect-[5/6] w-full rounded-md bg-[radial-gradient(ellipse_at_50%_35%,#2a2a2f,#0b0b0c_75%)] p-2">
          <ModelArt model={model} name={name} />
        </span>
        <span className="mt-2 truncate text-[10px] tracking-[0.14em] text-silkscreen-3 uppercase">{model.c}</span>
        <span className="line-clamp-2 text-[13px] font-semibold">{name}</span>
        {(own || used || model.d) && <span className="line-clamp-1 text-[11px] text-silkscreen-3">{own ? model.n : used ? `in ${usedText(used)}` : model.d}</span>}
      </button>
      {editing && <span className="p-1">{field}</span>}
      {pencil}
    </li>
  );
});
