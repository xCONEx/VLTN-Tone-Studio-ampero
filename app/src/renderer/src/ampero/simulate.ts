// `?mock=ampero`: the app against the simulated pedal.
import { createMockAmpero } from "./lib/mock-device.mjs";
import { AmperoSession } from "./lib/session.mjs";

export function simulatedAmpero(): () => Promise<AmperoSession> {
  const mock = createMockAmpero();
  return async () => {
    mock.replug();
    const session = new AmperoSession(mock.input, mock.output);
    session.access = mock.access;
    return session;
  };
}
