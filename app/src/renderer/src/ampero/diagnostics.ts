// The text of "Copy diagnostics": what someone reporting a problem pastes. Versions, the connection and the checks; no patch names or files.

export interface Diagnostics {
  app: string;
  system: string;
  status: string;
  error: string | null;
  port: string;
  ports: string[];
  firmware: string;
  slots: number;
  checks: { name: string; ok: boolean | null; detail: string }[];
}

export function diagnosticsText(d: Diagnostics): string {
  return [
    `HTN Tone Studio ${d.app}`,
    `System: ${d.system}`,
    `Connection: ${d.status}${d.error ? ` — ${d.error}` : ""}`,
    `Port: ${d.port || "none"}`,
    `MIDI outputs: ${d.ports.join(", ") || "none"}`,
    `Firmware: ${d.firmware || "unknown"}`,
    `Slots read: ${d.slots}`,
    ...d.checks.map((c) => `${c.ok === true ? "OK " : c.ok === false ? "NO " : "?  "} ${c.name}: ${c.detail}`),
  ].join("\n");
}
