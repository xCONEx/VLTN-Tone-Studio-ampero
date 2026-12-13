import { ipcRenderer, type IpcRendererEvent } from "electron";
import type { RemoteAction, RemoteApi } from "@shared/host/remote";
import { invoke } from "./invoke";

export const remoteApi: RemoteApi = {
  start: () => invoke("remote:start"),
  stop: () => invoke("remote:stop"),
  status: () => invoke("remote:status"),
  publish: (state) => invoke("remote:publish", state),
  onAction: (cb) => {
    const handler = (_e: IpcRendererEvent, action: RemoteAction) => cb(action);
    ipcRenderer.on("remote:action", handler);
    return () => ipcRenderer.removeListener("remote:action", handler);
  },
};
