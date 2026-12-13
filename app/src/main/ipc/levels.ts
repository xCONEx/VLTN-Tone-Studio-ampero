import { app, type BrowserWindow } from "electron";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { parseLevelsLine, type LevelsInput } from "@shared/host/levels";
import { HostError } from "@shared/ipc";
import { handle, sendTo } from "./handle";
import { logMain } from "./log";

// The native level reader (native/levels-mac.c, native/levels-win.cpp): one at a time, stopped when the window goes, the app quits or the renderer asks.
let child: ChildProcess | null = null;

const HELPER = process.platform === "win32" ? "ampero-levels.exe" : "ampero-levels";
const helperPath = () => (app.isPackaged ? join(process.resourcesPath, "levels", HELPER) : join(app.getAppPath(), "native", "bin", HELPER));

function stop(): void {
  child?.stdin?.end();
  child?.kill();
  child = null;
}

export function registerLevelsIpc(getWindow: () => BrowserWindow | null): () => void {
  handle("levels:start", (_e, match: unknown, wave: unknown): Promise<LevelsInput> => {
    if (typeof match !== "string" || !/^[\w .-]{1,40}$/.test(match)) throw new HostError("invalid", "Bad device name");
    if (wave !== undefined && !(Number.isInteger(wave) && (wave as number) >= 0 && (wave as number) < 64)) throw new HostError("invalid", "Bad channel");
    const path = helperPath();
    if ((process.platform !== "darwin" && process.platform !== "win32") || !existsSync(path)) throw new HostError("unsupported", "Reading every USB channel is not available on this computer.");
    stop();
    const proc = spawn(path, wave === undefined ? [match] : [match, String(wave)], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
    child = proc;
    return new Promise((resolve, reject) => {
      let ready = false;
      createInterface({ input: proc.stdout! }).on("line", (line) => {
        const got = parseLevelsLine(line);
        if (!got) return;
        if (got.kind === "levels") sendTo(getWindow, "levels:data", got.peaks);
        else if (got.kind === "wave") sendTo(getWindow, "levels:wave", got.samples);
        else if (got.kind === "ready") {
          ready = true;
          logMain("Event", `Level reader on ${got.input.name}, ${got.input.channels} channels`);
          resolve(got.input);
        } else if (!ready) reject(new HostError("io", got.text));
      });
      proc.on("error", (e) => reject(new HostError("io", e.message)));
      proc.on("exit", () => {
        if (child === proc) child = null;
        if (!ready) reject(new HostError("io", "The level reader stopped."));
      });
    });
  });
  handle("levels:stop", () => stop());
  return stop;
}
