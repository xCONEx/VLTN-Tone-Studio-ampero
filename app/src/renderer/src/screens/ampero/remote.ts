// Ties the phone remote to the app while it is on: what the phone shows, and what a tap on it does.
import { useEffect } from "react";
import { create } from "zustand";
import { host } from "@/host";
import { indexOfSlot, stepIndex } from "@/screens/setlist/setlist";
import { useAmpero } from "@/state/ampero";
import { useAmperoSetlists } from "@/state/ampero-setlists";
import type { RemoteAction, RemoteState, RemoteStatus } from "@shared/host/remote";

export const useRemote = create<{ status: RemoteStatus; error: string | null; set(on: boolean): Promise<void> }>((set) => ({
  status: { on: false, url: null, pin: null },
  error: null,
  async set(on) {
    const api = host.remote;
    if (!api) return;
    try {
      set({ status: await (on ? api.start() : api.stop()), error: null });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    }
  },
}));

const currentList = () => {
  const { setlists, currentId } = useAmperoSetlists.getState();
  return setlists.find((l) => l.id === currentId) ?? null;
};

export function remoteState(): RemoteState {
  const s = useAmpero.getState();
  const list = currentList();
  const slot = s.current ?? 0;
  return {
    connected: s.status === "ready",
    slot,
    name: s.patch?.name?.trim() || s.names[slot]?.trim() || "",
    scene: s.scene,
    sceneNames: s.patch?.sceneNames ?? ["", "", ""],
    list: list?.items.length ? { name: list.name, items: list.items.map((i) => i.name), index: indexOfSlot(list.items, s.current) } : null,
  };
}

export function runRemoteAction(a: RemoteAction): void {
  const s = useAmpero.getState();
  if (s.status !== "ready") return;
  const items = currentList()?.items ?? [];
  if (a.type === "scene") return s.setScene(a.scene);
  if (a.type === "item") {
    const item = items[a.index];
    if (item) void s.select(item.slot);
    return;
  }
  if (!items.length) return void s.step(a.dir);
  const target = items[stepIndex(indexOfSlot(items, s.current), a.dir, items.length)];
  if (target) void s.select(target.slot);
}

/** Mounted once, in the app frame */
export function useRemoteBridge(): void {
  const on = useRemote((r) => r.status.on);
  useEffect(() => {
    const api = host.remote;
    if (!on || !api) return;
    let last = "";
    const publish = () => {
      const state = remoteState();
      const text = JSON.stringify(state);
      if (text === last) return;
      last = text;
      void api.publish(state).catch(() => {});
    };
    publish();
    const off = [api.onAction(runRemoteAction), useAmpero.subscribe(publish), useAmperoSetlists.subscribe(publish)];
    return () => off.forEach((f) => f());
  }, [on]);
}
