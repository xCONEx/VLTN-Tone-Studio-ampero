// The phone remote: a page served on the local network to change scene and song from a phone. Off until started; signed in with a PIN.
// It can only do those three things. Owner: the Setlist screen (desktop app).

export interface RemoteState {
  connected: boolean;
  /** The patch the pedal is on */
  slot: number;
  name: string;
  scene: number;
  sceneNames: string[];
  /** The current setlist, when there is one, and where we are in it (-1: not on it) */
  list: { name: string; items: string[]; index: number } | null;
}

export type RemoteAction = { type: "scene"; scene: number } | { type: "step"; dir: 1 | -1 } | { type: "item"; index: number };

export interface RemoteStatus {
  on: boolean;
  url: string | null;
  pin: string | null;
}

export interface RemoteApi {
  start(): Promise<RemoteStatus>;
  stop(): Promise<RemoteStatus>;
  status(): Promise<RemoteStatus>;
  /** What the phone shows */
  publish(state: RemoteState): Promise<void>;
  onAction(cb: (action: RemoteAction) => void): () => void;
}

/** An action a phone sent, or null when it is not exactly one of the three */
export function parseRemoteAction(v: unknown): RemoteAction | null {
  if (!v || typeof v !== "object") return null;
  const a = v as Record<string, unknown>;
  const int = (n: unknown, max: number): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < max;
  if (a.type === "scene" && int(a.scene, 3)) return { type: "scene", scene: a.scene };
  if (a.type === "step" && (a.dir === 1 || a.dir === -1)) return { type: "step", dir: a.dir };
  if (a.type === "item" && int(a.index, 500)) return { type: "item", index: a.index };
  return null;
}

/** The state as it may be shown: known fields only, texts cut to size */
export function cleanRemoteState(v: unknown): RemoteState | null {
  if (!v || typeof v !== "object") return null;
  const s = v as Record<string, any>;
  const text = (t: unknown) => (typeof t === "string" ? t.slice(0, 80) : "");
  const num = (n: unknown) => (Number.isInteger(n) ? (n as number) : 0);
  const list = s.list && Array.isArray(s.list.items) ? { name: text(s.list.name), items: s.list.items.slice(0, 500).map(text), index: num(s.list.index) } : null;
  return { connected: !!s.connected, slot: num(s.slot), name: text(s.name), scene: num(s.scene), sceneNames: [0, 1, 2].map((i) => text(s.sceneNames?.[i])), list };
}
