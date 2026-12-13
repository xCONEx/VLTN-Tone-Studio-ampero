import { ipcRenderer, type IpcRendererEvent } from "electron";
import type { LevelsApi } from "@shared/host/levels";
import { invoke } from "./invoke";

export const levelsApi: LevelsApi = {
  start: (match, wave) => invoke("levels:start", match, wave),
  stop: () => invoke("levels:stop"),
  onWave: (cb) => {
    const handler = (_e: IpcRendererEvent, samples: number[]) => cb(samples);
    ipcRenderer.on("levels:wave", handler);
    return () => ipcRenderer.removeListener("levels:wave", handler);
  },
  onLevels: (cb) => {
    const handler = (_e: IpcRendererEvent, peaks: number[]) => cb(peaks);
    ipcRenderer.on("levels:data", handler);
    return () => ipcRenderer.removeListener("levels:data", handler);
  },
};
