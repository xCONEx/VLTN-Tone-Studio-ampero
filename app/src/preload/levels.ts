import { ipcRenderer, type IpcRendererEvent } from "electron";
import type { LevelsApi } from "@shared/host/levels";
import { invoke } from "./invoke";

export const levelsApi: LevelsApi = {
  start: (match) => invoke("levels:start", match),
  stop: () => invoke("levels:stop"),
  onLevels: (cb) => {
    const handler = (_e: IpcRendererEvent, peaks: number[]) => cb(peaks);
    ipcRenderer.on("levels:data", handler);
    return () => ipcRenderer.removeListener("levels:data", handler);
  },
};
