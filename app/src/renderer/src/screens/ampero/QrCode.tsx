// A QR code drawn as one SVG path, black on white with its quiet border, so a phone camera reads it on a dark screen.
import qrcode from "qrcode-generator";

export function QrCode({ text, label }: { text: string; label: string }) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let path = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
  return (
    <svg role="img" aria-label={label} viewBox={`-4 -4 ${n + 8} ${n + 8}`} shapeRendering="crispEdges" className="size-36 shrink-0 rounded-lg bg-white">
      <path d={path} fill="#000" />
    </svg>
  );
}
