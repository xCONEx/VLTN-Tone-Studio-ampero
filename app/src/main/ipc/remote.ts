import type { BrowserWindow } from "electron";
import { HostError } from "@shared/ipc";
import { lanAddresses } from "./band-sync";
import { handle, sendTo } from "./handle";
import { logMain } from "./log";
import { RemoteServer } from "./remote-server";

/** The phone remote's IPC. Returns the stop function: the server goes with the window and the app. */
export function registerRemoteIpc(getWindow: () => BrowserWindow | null): () => void {
  const server = new RemoteServer((action) => sendTo(getWindow, "remote:action", action));
  handle("remote:start", async () => {
    // Wi-Fi and Ethernet interfaces first: virtual adapters often hold private addresses too
    const found = lanAddresses().sort((a, b) => Number(/^(en|eth|wl|Wi-?Fi|Ethernet)/i.test(b.name)) - Number(/^(en|eth|wl|Wi-?Fi|Ethernet)/i.test(a.name)));
    if (!found.length) throw new HostError("unsupported", "This computer is not on a local network. Join the same Wi-Fi as the phone.");
    const status = await server.start(found[0]!.address);
    logMain("Event", "Phone remote started");
    return status;
  });
  handle("remote:stop", () => server.stop());
  handle("remote:status", () => server.status());
  handle("remote:publish", (_e, state: unknown) => server.publish(state));
  return () => {
    server.stop();
  };
}
