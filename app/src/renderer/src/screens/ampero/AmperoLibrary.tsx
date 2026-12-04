import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { modelByCode, pictureUrl } from "@/ampero/catalog";
import { ampOf, chainOf, moduleColor, MODULE_NAMES } from "@/ampero/chain";
import { useShallow } from "zustand/react/shallow";
import { useAmpero, type PatchSummary } from "@/state/ampero";
import { useNav } from "@/state/nav";
import { displayName, useAliases, useModelName } from "@/ampero/names";
import { fold } from "@/ampero/search";
import { OrganizePatch } from "./OrganizePatch";
import { PresetFile } from "./PresetFile";

type Filter = "all" | "used" | "empty";
const ROW = 36;

/** Every patch of the Ampero II as a row: slot, name, the chain as a row of colours, and the amp. Patches are read in the background. */
export function AmperoLibrary() {
  const s = useAmpero(useShallow((st) => ({ status: st.status, error: st.error, names: st.names, summaries: st.summaries, summaryDone: st.summaryDone, current: st.current, edited: st.edited, scanning: st.scanning, organizing: st.organizing, select: st.select, scanAll: st.scanAll, cancelScan: st.cancelScan })));
  const go = useNav((n) => n.go);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<number | null>(null);
  const aliases = useAliases((a) => a.all);
  const ready = s.status === "ready";
  // Only the rows in view are drawn (every row is ROW px high), so 300 patches cost about 30 rows of DOM.
  const listRef = useRef<HTMLUListElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewH, setViewH] = useState(700);
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const read = () => setViewH(el.clientHeight);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready]);
  const pick = useCallback((i: number) => setPicked(i), []);
  const openRig = useCallback(
    (i: number) => {
      void useAmpero.getState().select(i);
      go("rig");
    },
    [go],
  );

  const rows = useMemo(() => {
    const q = fold(query.trim());
    return s.names
      .map((name, i) => ({ name: name.trim(), i }))
      .filter(({ name, i }) => {
        const empty = name === "Empty";
        if (filter === "used" && empty) return false;
        if (filter === "empty" && !empty) return false;
        if (!q) return true;
        // Any block of the patch counts, so an IR or a Sound Clone finds the patches that use it.
        const sum = s.summaries[i];
        const blocks = sum ? chainOf(sum).map((c) => `${displayName(c.code, modelByCode(c.code), aliases)} ${modelByCode(c.code)?.n ?? ""}`) : [];
        return String(i + 1).includes(q) || fold([name, ...blocks].join(" | ")).includes(q);
      });
  }, [s.names, s.summaries, filter, query, aliases]);

  const used = s.names.filter((n) => n.trim() !== "Empty").length;
  const missing = s.names.filter((n, i) => n.trim() !== "Empty" && !(s.summaries[i]?.codes.length && s.summaries[i].name === n.trim())).length;
  const open = picked ?? s.current;
  const summary = open !== null ? s.summaries[open] : undefined;

  return (
    <main className="flex h-full min-h-0 flex-col gap-3 px-7 pb-4 text-sm" data-testid="ampero-library">
      <header className="flex items-baseline gap-4">
        <h1 className="text-[28px] leading-tight font-medium">Library</h1>
        {ready && s.scanning && !s.organizing && <span className="text-xs text-silkscreen-3">Reading patches… {s.summaryDone} of {s.names.length}. The pedal steps through them and comes back.</span>}
        {ready && s.scanning && !s.organizing && (
          <button type="button" onClick={s.cancelScan} className="rounded-pill bg-white/10 px-3 py-1 text-xs hover:bg-white/20">
            Stop reading
          </button>
        )}
      </header>
      {ready && !s.scanning && missing > 0 && (
        <div className="glass-float flex flex-wrap items-center gap-3 rounded-xl px-4 py-2.5 text-xs text-silkscreen-2" role="note">
          <span className="min-w-0 flex-1">
            {missing} patches have no chain shown yet. To read them the pedal goes through each patch for about {Math.max(1, Math.round((missing * 0.5) / 60))} minute(s) and then returns to the one you are on. {s.edited ? "Save or discard your changes first." : "Do it when you are not playing."}
          </span>
          <button type="button" disabled={s.edited} onClick={() => void s.scanAll()} className="rounded-pill bg-white px-4 py-1.5 font-semibold text-black disabled:opacity-50">
            Read patches
          </button>
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_20rem] gap-4">
        <section className="glass-float flex min-h-0 flex-col rounded-2xl" aria-label="On the Ampero">
          <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-3">
            <h2 className="text-base font-semibold">
              On Ampero II Stomp <span className="ml-2 text-xs font-normal text-silkscreen-3">{ready ? `${used} used, ${s.names.length - used} empty` : "not connected"}</span>
            </h2>
            <span className="ml-auto flex gap-1 rounded-pill bg-white/8 p-0.5" role="group" aria-label="Show">
              {(["all", "used", "empty"] as const).map((f) => (
                <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`rounded-pill px-3 py-1 ${filter === f ? "bg-white/20" : "text-silkscreen-3"}`}>
                  {f === "all" ? `All ${s.names.length || 300}` : f === "used" ? "Used" : "Empty"}
                </button>
              ))}
            </span>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search patch, amp, IR or NAM" className="w-56 rounded-pill border bg-background/60 px-3 py-1.5" />
          </div>
          {!ready ? (
            <p className="p-6 text-silkscreen-3">{s.error ?? "Connect the Ampero to see its patches. Tone Studio connects by itself when it is plugged in."}</p>
          ) : (
            <>
              <div className="grid grid-cols-[3.5rem_14rem_1fr_14rem] gap-3 px-4 py-2 text-xs text-silkscreen-3">
                <span>Slot</span>
                <span>Name</span>
                <span>Chain</span>
                <span>Amp</span>
              </div>
              <ul ref={listRef} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)} className="min-h-0 flex-1 overflow-auto px-2 pb-2">
                {(() => {
                  const first = Math.max(0, Math.floor(scrollTop / ROW) - 6);
                  const last = Math.min(rows.length, Math.ceil((scrollTop + viewH) / ROW) + 6);
                  return (
                    <>
                      <li aria-hidden style={{ height: first * ROW }} />
                      {rows.slice(first, last).map(({ name, i }) => (
                        <LibraryRow key={i} name={name} i={i} sum={s.summaries[i]} isOpen={open === i} isCurrent={i === s.current} onPick={pick} onOpen={openRig} />
                      ))}
                      <li aria-hidden style={{ height: (rows.length - last) * ROW }} />
                    </>
                  );
                })()}
              </ul>
            </>
          )}
        </section>

        <aside className="flex min-h-0 flex-col gap-3 overflow-auto" aria-label="Patch">
          {open !== null && ready ? (
            <>
              <div>
                <h2 className="truncate text-[28px] leading-tight font-semibold">{s.names[open]?.trim() || "(no name)"}</h2>
                <p className="text-xs text-silkscreen-3">Slot {String(open + 1).padStart(2, "0")} on Ampero II Stomp</p>
              </div>
              <h3 className="text-xs font-semibold text-silkscreen-2">Chain</h3>
              <ul className="glass-float rounded-xl p-2">
                {summary && chainOf(summary).length ? (
                  chainOf(summary).map((slot) => {
                    const model = modelByCode(slot.code);
                    const url = pictureUrl(model);
                    return (
                      <li key={slot.position} className="flex items-center gap-2 px-1 py-1">
                        {url ? <img src={url} alt="" className="h-6 w-6 object-contain" draggable={false} /> : <span className="size-6 rounded" style={{ background: moduleColor(slot.module) }} />}
                        <span className="w-14 text-[11px] text-silkscreen-3">{MODULE_NAMES[slot.module]}</span>
                        <span className="flex-1 truncate">{displayName(slot.code, model, aliases)}</span>
                        <span className={`size-1.5 rounded-full ${summary.on[slot.sid] === 1 ? "bg-led-on" : "bg-led-off"}`} aria-hidden />
                      </li>
                    );
                  })
                ) : (
                  <li className="p-2 text-silkscreen-3">{summary ? "An empty slot." : "Not read yet. Use Read patches above."}</li>
                )}
              </ul>
              <PresetFile key={`file-${open}`} slot={open} />
              <OrganizePatch key={open} slot={open} />
              <div className="mt-auto flex flex-col gap-2">
                <button
                  type="button"
                  disabled={s.names[open]?.trim() === "Empty"}
                  onClick={() => {
                    void s.select(open);
                    go("rig");
                  }}
                  className="rounded-pill bg-white px-4 py-2.5 font-semibold text-black disabled:opacity-40"
                >
                  Open in Rig
                </button>
                <p className="text-xs text-silkscreen-3">Double-click a row to open it in the Rig. If the patch on the pedal has unsaved changes, you are asked first.</p>
              </div>
            </>
          ) : (
            <p className="text-silkscreen-3">Select a slot</p>
          )}
        </aside>
      </div>
    </main>
  );
}

function Squares({ summary }: { summary: PatchSummary | undefined }) {
  const used = summary ? chainOf(summary) : [];
  const byPosition = new Map(used.map((c) => [c.position, c]));
  return (
    <span className="flex gap-1" aria-hidden>
      {Array.from({ length: 12 }, (_, pos) => {
        const slot = byPosition.get(pos);
        if (!slot) return <span key={pos} className="size-3 rounded-[3px] bg-white/8" />;
        const on = summary!.on[slot.sid] === 1;
        return <span key={pos} className="size-3 rounded-[3px]" style={on ? { background: moduleColor(slot.module) } : { boxShadow: `inset 0 0 0 1.5px ${moduleColor(slot.module)}`, opacity: 0.6 }} />;
      })}
    </span>
  );
}

interface RowProps {
  name: string;
  i: number;
  sum: PatchSummary | undefined;
  isOpen: boolean;
  isCurrent: boolean;
  onPick(i: number): void;
  onOpen(i: number): void;
}

const LibraryRow = memo(function LibraryRow({ name, i, sum, isOpen, isCurrent, onPick, onOpen }: RowProps) {
  const amp = sum ? ampOf(sum) : null;
  const ampName = useModelName(amp?.slot.code ?? 0, amp?.model);
  return (
    <li style={{ height: ROW }}>
      <button
        type="button"
        onClick={() => onPick(i)}
        onDoubleClick={() => onOpen(i)}
        className={`grid h-full w-full grid-cols-[3.5rem_14rem_1fr_14rem] items-center gap-3 rounded-lg px-2 text-left hover:bg-white/5 ${isOpen ? "bg-white/10" : ""} ${isCurrent ? "font-semibold" : ""}`}
      >
        <span className="tabular-nums text-silkscreen-3">{String(i + 1).padStart(2, "0")}</span>
        <span className={`truncate ${name === "Empty" ? "text-silkscreen-3" : ""}`}>{name || "(no name)"}</span>
        <Squares summary={sum} />
        <span className="flex items-center gap-2 truncate text-silkscreen-2">
          {amp && <span className="size-2 shrink-0 rounded-sm" style={{ background: moduleColor(amp.slot.module) }} aria-hidden />}
          <span className="truncate">{amp ? ampName : ""}</span>
        </span>
      </button>
    </li>
  );
});
