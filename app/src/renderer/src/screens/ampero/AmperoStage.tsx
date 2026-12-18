import { useEffect, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { indexOfSlot, stepIndex } from "@/screens/setlist/setlist";
import { amperoDrift, useAmperoSetlists } from "@/state/ampero-setlists";
import { useAmpero } from "@/state/ampero";

const label = (slot: number) => String(slot + 1).padStart(3, "0");

/**
 * Full-window view for the stage: the current patch very large, the next one under it, your note, the three scenes as big buttons, the
 * whole list to jump in, and a clock. → / Space / Page Down play the next patch, ← / Page Up the previous, 1 2 3 the scenes, Esc leaves. It follows the footswitch: when the pedal changes patch, the list moves with it. The
 * "save your changes?" question of a patch change still shows on top (z-50 over this z-40).
 */
export function AmperoStage() {
  const stage = useAmperoSetlists((s) => s.stage);
  const lists = useAmperoSetlists((s) => s.setlists);
  const currentId = useAmperoSetlists((s) => s.currentId);
  const slot = useAmpero((s) => s.current);
  const names = useAmpero((s) => s.names);
  const connected = useAmpero((s) => s.status === "ready");
  const select = useAmpero((s) => s.select);
  const scene = useAmpero((s) => s.scene);
  const sceneNames = useAmpero((s) => s.patch?.sceneNames);
  const sceneCount = useAmpero((s) => s.patch?.scenes ?? 3);
  const setScene = useAmpero((s) => s.setScene);
  const elapsed = useElapsed(stage);
  const list = lists.find((l) => l.id === currentId);
  const items = list?.items ?? [];
  // The wanted patch shows at once; the pedal catches up. Fast presses go on from the wanted one, not from the pedal's.
  const [wanted, setWanted] = useState<number | null>(null);
  useEffect(() => {
    if (wanted === null) return;
    if (wanted === slot) return setWanted(null);
    const t = setTimeout(() => setWanted(null), 2500);
    return () => clearTimeout(t);
  }, [wanted, slot]);
  const shownSlot = wanted ?? slot;
  const at = indexOfSlot(items, connected ? shownSlot : null);
  const go = (dir: 1 | -1) => {
    const target = items[stepIndex(at, dir, items.length)];
    if (!connected || !target) return;
    setWanted(target.slot);
    void select(target.slot);
  };

  useEffect(() => {
    if (stage && !list) useAmperoSetlists.getState().setStage(false);
  }, [stage, list]);

  useEffect(() => {
    if (!stage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return useAmperoSetlists.getState().setStage(false);
      if (document.querySelector('[role="alertdialog"], [role="dialog"]')) return;
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") go(1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") go(-1);
      else if (["1", "2", "3"].includes(e.key) && connected) setScene(Number(e.key) - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!stage || !list) return null;
  const cur = at >= 0 ? items[at] : null;
  const next = items[stepIndex(at, 1, items.length)];
  const warn = cur && amperoDrift(cur, names).kind !== "ok";
  return (
    <div role="region" aria-label="Stage mode" className="fixed inset-x-0 top-[52px] bottom-0 z-40 flex flex-col bg-[var(--enclosure)] p-8 text-silkscreen">
      <style>{"@keyframes stagefade{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}"}</style>
      <div className="flex items-center gap-3 text-silkscreen-3">
        <span className="text-lg font-[650]">{list.name}</span>
        <span className="text-sm">{at >= 0 ? `${at + 1} of ${items.length}` : `${items.length} patches`}</span>
        {!connected && <span className="text-sm text-led-warn">The Ampero isn't connected</span>}
        <span className="flex-1" />
        <span className="text-2xl tabular-nums" title="Time on stage">{elapsed}</span>
        <Button variant="ghost" size="icon" aria-label="Leave stage mode" onClick={() => useAmperoSetlists.getState().setStage(false)}>
          <XIcon aria-hidden />
        </Button>
      </div>
      <div className="flex flex-1 items-center gap-6">
        <Button variant="outline" className="h-full max-h-64 w-24" aria-label="Previous patch" disabled={!connected} onClick={() => go(-1)}>
          <ChevronLeftIcon className="size-10" aria-hidden />
        </Button>
        <div className="flex min-w-0 flex-1 flex-col items-center gap-4 text-center">
          {cur ? (
            <>
              <span className="text-2xl font-semibold text-silkscreen-3 tabular-nums">{label(cur.slot)}</span>
              <h1 key={cur.slot} style={{ animation: "stagefade 0.18s ease-out" }} className={cn("m-0 max-w-full truncate text-[clamp(56px,12vw,180px)] leading-none font-bold tracking-[-0.03em]", warn && "text-led-warn")}>{cur.name}</h1>
              {cur.note && <p className="m-0 text-3xl text-silkscreen-2">{cur.note}</p>}
            </>
          ) : (
            <h1 className="m-0 text-5xl font-bold text-silkscreen-3">{connected ? "Press → to start the setlist" : "Waiting for the Ampero"}</h1>
          )}
        </div>
        <Button variant="outline" className="h-full max-h-64 w-24" aria-label="Next patch" disabled={!connected} onClick={() => go(1)}>
          <ChevronRightIcon className="size-10" aria-hidden />
        </Button>
      </div>
      <div role="group" aria-label="Scenes" className={cn("mb-4 grid gap-4", sceneCount === 5 ? "grid-cols-5" : sceneCount === 4 ? "grid-cols-4" : "grid-cols-3")}>
        {Array.from({ length: sceneCount }, (_, n) => n).map((n) => (
          <button key={n} type="button" aria-pressed={scene === n} disabled={!connected} onClick={() => setScene(n)} className={cn("flex h-28 flex-col items-center justify-center rounded-2xl text-4xl font-bold tracking-tight transition disabled:opacity-40", scene === n ? "bg-[var(--accent-stage)] text-black" : "bg-white/8 text-silkscreen-2 hover:bg-white/15")}>
            {sceneNames?.[n]?.trim() || `Scene ${n + 1}`}
            <span className="text-xs font-medium opacity-60">{n + 1}</span>
          </button>
        ))}
      </div>
      <ol aria-label="Setlist" className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {items.map((item, i) => (
          <li key={item.id} className="shrink-0">
            <button type="button" aria-current={i === at || undefined} disabled={!connected} onClick={() => { setWanted(item.slot); void select(item.slot); }} ref={(el) => { if (i === at) el?.scrollIntoView?.({ block: "nearest", inline: "center" }); }} className={cn("rounded-pill px-4 py-2 text-sm", i === at ? "bg-white font-semibold text-black" : i < at ? "bg-white/5 text-silkscreen-4" : "bg-white/10 text-silkscreen-2 hover:bg-white/20")}>
              {i + 1}. {item.name}
            </button>
          </li>
        ))}
      </ol>
      <div className="flex items-baseline justify-center gap-3 text-2xl text-silkscreen-3">
        <span>Next</span>
        {next && <span className="font-semibold text-silkscreen-2">{next.name}</span>}
        {next && <span className="tabular-nums">{label(next.slot)}</span>}
      </div>
    </div>
  );
}

/** Time since stage mode was opened, as m:ss or h:mm:ss */
function useElapsed(running: boolean) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) return;
    setSeconds(0);
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [running]);
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(seconds / 3600);
  return `${h ? `${h}:${two(Math.floor(seconds / 60) % 60)}` : Math.floor(seconds / 60)}:${two(seconds % 60)}`;
}
