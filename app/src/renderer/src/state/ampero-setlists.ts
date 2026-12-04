// Setlists for the Ampero: patches in the order a gig plays them, kept in localStorage like the Valeton ones. An item points at a slot and
// remembers the patch's name, because slots get overwritten: if the name in the slot changes, the setlist says so.
import { create } from "zustand";
import { move, newId, NAME_MAX, NOTE_MAX } from "@/screens/setlist/setlist";

const KEY = "ampero.setlists.v1";

export interface AmperoSetlistItem {
  id: string;
  slot: number;
  name: string;
  note: string;
}

export interface AmperoSetlist {
  id: string;
  name: string;
  items: AmperoSetlistItem[];
}

interface Saved {
  setlists: AmperoSetlist[];
  currentId: string | null;
}

function load(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (v?.v === 1 && Array.isArray(v.setlists)) return { setlists: v.setlists, currentId: v.currentId ?? null };
  } catch {
    /* unreadable: start empty */
  }
  return { setlists: [], currentId: null };
}

interface State extends Saved {
  stage: boolean;
  setStage(on: boolean): void;
  create(name: string): void;
  select(id: string | null): void;
  rename(id: string, name: string): void;
  remove(id: string): void;
  addItem(id: string, slot: number, name: string): void;
  removeItem(id: string, itemId: string): void;
  moveItem(id: string, from: number, to: number): void;
  setNote(id: string, itemId: string, note: string): void;
  relink(id: string, itemId: string, to: { slot: number; name: string }): void;
}

export const useAmperoSetlists = create<State>((set, get) => {
  const commit = (patch: Partial<Saved>) => {
    set(patch);
    const { setlists, currentId } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ v: 1, setlists, currentId }));
    } catch {
      /* storage full: setlists last for this session */
    }
  };
  const edit = (id: string, f: (l: AmperoSetlist) => AmperoSetlist) => commit({ setlists: get().setlists.map((l) => (l.id === id ? f(l) : l)) });
  const editItem = (id: string, itemId: string, f: (i: AmperoSetlistItem) => AmperoSetlistItem) => edit(id, (l) => ({ ...l, items: l.items.map((i) => (i.id === itemId ? f(i) : i)) }));
  return {
    ...load(),
    stage: false,
    setStage: (stage) => set({ stage }),
    create(name) {
      const list: AmperoSetlist = { id: newId(), name: name.trim().slice(0, NAME_MAX) || "New setlist", items: [] };
      commit({ setlists: [...get().setlists, list], currentId: list.id });
    },
    select: (currentId) => commit({ currentId }),
    rename: (id, name) => edit(id, (l) => ({ ...l, name: name.trim().slice(0, NAME_MAX) || l.name })),
    remove(id) {
      const rest = get().setlists.filter((l) => l.id !== id);
      commit({ setlists: rest, currentId: get().currentId === id ? (rest[0]?.id ?? null) : get().currentId });
    },
    addItem: (id, slot, name) => edit(id, (l) => ({ ...l, items: [...l.items, { id: newId(), slot, name, note: "" }] })),
    removeItem: (id, itemId) => edit(id, (l) => ({ ...l, items: l.items.filter((i) => i.id !== itemId) })),
    moveItem: (id, from, to) => edit(id, (l) => ({ ...l, items: move(l.items, from, to) })),
    setNote: (id, itemId, note) => editItem(id, itemId, (i) => ({ ...i, note: note.slice(0, NOTE_MAX) })),
    relink: (id, itemId, to) => editItem(id, itemId, (i) => ({ ...i, ...to })),
  };
});

/** Does the slot still hold the patch the item was made for? Not read yet counts as fine. */
export function amperoDrift(item: AmperoSetlistItem, names: readonly string[]): { kind: "ok" } | { kind: "renamed"; now: string } | { kind: "moved"; slot: number } {
  const same = (a: string, b: string) => a.trim() === b.trim();
  const here = names[item.slot];
  if (here === undefined || same(here, item.name)) return { kind: "ok" };
  const elsewhere = names.map((n, slot) => ({ n, slot })).filter(({ n }) => same(n, item.name));
  return elsewhere.length === 1 ? { kind: "moved", slot: elsewhere[0].slot } : { kind: "renamed", now: here.trim() };
}
