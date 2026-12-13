import { request } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({ app: { getPath: () => "/tmp", getVersion: () => "0" }, ipcMain: { handle: () => {} }, dialog: {} }));

const { RemoteServer } = await import("./remote-server");

let server: InstanceType<typeof RemoteServer> | null = null;
afterEach(() => server?.stop());

interface Ask {
  method?: string;
  path: string;
  body?: string;
  headers?: Record<string, string>;
}

async function running(onAction = vi.fn()) {
  server = new RemoteServer(onAction);
  const status = await server.start("127.0.0.1", 0);
  const url = new URL(status.url!);
  const ask = ({ method = "GET", path, body, headers = {} }: Ask) =>
    new Promise<{ status: number; text: string }>((resolve, reject) => {
      const req = request({ host: url.hostname, port: url.port, method, path, headers }, (res) => {
        let text = "";
        res.on("data", (c) => (text += c));
        res.on("end", () => resolve({ status: res.statusCode!, text }));
      });
      req.on("error", reject);
      req.end(body);
    });
  const post = (path: string, data: unknown, token = "") => ask({ method: "POST", path, body: JSON.stringify(data), headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` } });
  const signIn = async () => JSON.parse((await post("/api/login", { pin: status.pin })).text).token as string;
  return { ask, post, signIn, status, onAction };
}

describe("phone remote server", () => {
  it("serves the page, and the state only after the PIN", async () => {
    const { ask, post, signIn } = await running();
    expect((await ask({ path: "/" })).text).toContain("HTN Tone Studio");
    expect((await ask({ path: "/api/state" })).status).toBe(401);
    expect((await post("/api/login", { pin: "000000x" })).status).toBe(403);
    const token = await signIn();
    server!.publish({ connected: true, slot: 9, name: "Lead", scene: 2, sceneNames: ["a", "b", "c"], extra: 1 });
    const state = await ask({ path: "/api/state", headers: { Authorization: `Bearer ${token}` } });
    expect(JSON.parse(state.text)).toEqual({ connected: true, slot: 9, name: "Lead", scene: 2, sceneNames: ["a", "b", "c"], list: null });
  });

  it("passes on only the three actions, signed in", async () => {
    const { post, signIn, onAction } = await running();
    expect((await post("/api/action", { type: "scene", scene: 1 })).status).toBe(401);
    const token = await signIn();
    expect((await post("/api/action", { type: "scene", scene: 1 }, token)).status).toBe(200);
    for (const bad of [{ type: "scene", scene: 3 }, { type: "save", slot: 1 }, { type: "step", dir: 2 }]) expect((await post("/api/action", bad, token)).status).toBe(400);
    expect(onAction.mock.calls).toEqual([[{ type: "scene", scene: 1 }]]);
  });

  it("refuses another host name, another content type, a big body and guessing", async () => {
    const { ask, post } = await running();
    expect((await ask({ path: "/", headers: { Host: "evil.example" } })).status).toBe(403);
    expect((await ask({ method: "POST", path: "/api/login", body: "pin=1", headers: { "Content-Type": "application/x-www-form-urlencoded" } })).status).toBe(415);
    expect((await post("/api/login", { pin: "1".repeat(900) })).status).toBe(413);
    for (let i = 0; i < 5; i++) await post("/api/login", { pin: "x" });
    expect(JSON.parse((await post("/api/login", { pin: "x" })).text).reason).toBe("locked");
  });
});
