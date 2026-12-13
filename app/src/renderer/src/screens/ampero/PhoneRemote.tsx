// The switch of the phone remote, with the address and PIN to type on the phone.
import { useEffect } from "react";
import { host } from "@/host";
import { useRemote } from "./remote";
import { QrCode } from "./QrCode";

export function PhoneRemote() {
  const status = useRemote((r) => r.status);
  const error = useRemote((r) => r.error);
  const set = useRemote((r) => r.set);
  useEffect(() => {
    void host.remote?.status().then((s) => useRemote.setState({ status: s }), () => {});
  }, []);
  if (!host.remote) return null;
  return (
    <section aria-label="Phone remote" className="mt-3 flex flex-wrap items-center gap-4 rounded-xl bg-white/5 p-3">
      <h3 className="text-xs font-semibold text-silkscreen-2">Phone remote</h3>
      {status.on ? (
        <>
          {/* The PIN rides after "#", which a browser never sends over the network */}
          <QrCode text={`${status.url}/#pin=${status.pin}`} label="QR code that opens the remote on the phone" />
          <span className="text-xs text-silkscreen-3">On the same Wi-Fi, point the phone's camera at the code, or open</span>
          <code className="text-base font-semibold select-all">{status.url}</code>
          <span className="text-xs text-silkscreen-3">PIN</span>
          <code className="text-xl font-bold tracking-[0.2em] select-all">{status.pin}</code>
        </>
      ) : (
        <span className="text-xs text-silkscreen-3">Change scene and song from a phone, with nothing to install. Use a network you trust.</span>
      )}
      <span className="flex-1" />
      <button type="button" aria-pressed={status.on} onClick={() => void set(!status.on)} className="rounded-pill bg-white/10 px-4 py-1.5 hover:bg-white/20 aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:text-black">
        {status.on ? "Turn off" : "Turn on"}
      </button>
      {error && <p role="alert" className="w-full text-xs text-led-warn">{error}</p>}
    </section>
  );
}
