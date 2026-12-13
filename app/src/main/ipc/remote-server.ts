// The phone remote's server. Listens on one private LAN address, only while started. Every request must name this server by address
// (against DNS rebinding); everything but the page needs the token a PIN sign-in gives; a phone can change scene and song, nothing else.
// Not encrypted: the PIN is the only protection, so it is for a trusted network.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { cleanRemoteState, parseRemoteAction, type RemoteAction, type RemoteState, type RemoteStatus } from "@shared/host/remote";
import { PinAuth } from "./band-sync-auth";
import { hostAllowed } from "./band-sync";
import { PAGE, SCRIPT, STYLE } from "./remote-page";

export const REMOTE_PORT = 8737;
const MAX_BODY = 512;

const HEADERS = {
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
};
const FILES: Record<string, [string, string]> = { "/": [PAGE, "text/html"], "/app.css": [STYLE, "text/css"], "/app.js": [SCRIPT, "text/javascript"] };

export class RemoteServer {
  private http: Server | null = null;
  private auth = new PinAuth();
  private address: string | null = null;
  private port = 0;
  private state: RemoteState = { connected: false, slot: 0, name: "", scene: 0, sceneNames: ["", "", ""], list: null };

  constructor(private onAction: (action: RemoteAction) => void) {}

  status(): RemoteStatus {
    return this.http ? { on: true, url: `http://${this.address}:${this.port}`, pin: this.auth.current() } : { on: false, url: null, pin: null };
  }

  publish(state: unknown): void {
    this.state = cleanRemoteState(state) ?? this.state;
  }

  async start(address: string, port = REMOTE_PORT): Promise<RemoteStatus> {
    if (this.http) return this.status();
    const listen = (server: Server, p: number) =>
      new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(p, address, () => {
          server.off("error", reject);
          resolve();
        });
      });
    const make = () => createServer((req, res) => void this.serve(req, res).catch(() => res.destroy()));
    let server = make();
    try {
      await listen(server, port);
    } catch {
      // The usual port is taken: any free one
      server = make();
      await listen(server, 0);
    }
    server.headersTimeout = 5000;
    server.requestTimeout = 5000;
    server.maxConnections = 16;
    this.http = server;
    this.address = address;
    this.port = (server.address() as { port: number }).port;
    this.auth.rotate();
    return this.status();
  }

  stop(): RemoteStatus {
    this.auth.endSessions();
    this.http?.closeAllConnections();
    this.http?.close();
    this.http = null;
    return this.status();
  }

  private send(res: ServerResponse, status: number, body: string, type = "application/json"): void {
    res.writeHead(status, { ...HEADERS, "Content-Type": `${type}; charset=utf-8` });
    res.end(body);
  }

  private async serve(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!hostAllowed(req.headers.host, this.address, this.port)) return this.send(res, 403, "{}");
    const path = req.url ?? "/";
    if (req.method === "GET" && Object.hasOwn(FILES, path)) return this.send(res, 200, FILES[path]![0], FILES[path]![1]);
    const token = /^Bearer (.{1,100})$/.exec(req.headers.authorization ?? "")?.[1] ?? "";
    if (req.method === "GET" && path === "/api/state") {
      return this.auth.hasSession(token) ? this.send(res, 200, JSON.stringify(this.state)) : this.send(res, 401, "{}");
    }
    if (req.method !== "POST" || (path !== "/api/login" && path !== "/api/action")) return this.send(res, 404, "{}");
    // A JSON content type cannot be sent by another site's plain form, and another site's script is stopped by the browser
    if (!String(req.headers["content-type"]).startsWith("application/json")) return this.send(res, 415, "{}");
    const body = await readBody(req);
    if (body === null) return this.send(res, 413, "{}");
    let data: unknown;
    try {
      data = JSON.parse(body);
    } catch {
      return this.send(res, 400, "{}");
    }
    if (path === "/api/login") {
      const pin = (data as { pin?: unknown } | null)?.pin;
      const got = this.auth.signIn(req.socket.remoteAddress ?? "", typeof pin === "string" ? pin : "");
      return got.ok ? this.send(res, 200, JSON.stringify({ token: got.token })) : this.send(res, 403, JSON.stringify({ reason: got.reason, retryAfter: got.retryAfter }));
    }
    if (!this.auth.hasSession(token)) return this.send(res, 401, "{}");
    const action = parseRemoteAction(data);
    if (!action) return this.send(res, 400, "{}");
    this.onAction(action);
    this.send(res, 200, "{}");
  }
}

async function readBody(req: IncomingMessage): Promise<string | null> {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > MAX_BODY) return null;
  }
  return body;
}
