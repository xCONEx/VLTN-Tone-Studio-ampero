// Colours for drawing an Ampero model as a pedal: the average colour of the model's own picture, so a Tweed amp is tan and a Green Drive
// is green, and the writing colour that reads on it. Measured once per picture, in the browser.
import { useEffect, useState } from "react";

const cache = new Map<string, string>();
const pending = new Map<string, Promise<string>>();

export const FALLBACK_BODY = "#4b4f57";
/** A capture has no picture of its own: every one is painted the same, so it stands out from the built-in models */
export const NAM_PAINT = "#4a3a78";

/** Average of the opaque pixels of the picture, as #rrggbb. */
function measure(url: string): Promise<string> {
  const known = cache.get(url);
  if (known) return Promise.resolve(known);
  let job = pending.get(url);
  if (!job) {
    job = new Promise<string>((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement("canvas");
          c.width = c.height = 12;
          const g = c.getContext("2d", { willReadFrequently: true })!;
          g.drawImage(img, 0, 0, 12, 12);
          const d = g.getImageData(0, 0, 12, 12).data;
          let r = 0,
            gr = 0,
            b = 0,
            n = 0;
          for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 200) continue;
            r += d[i];
            gr += d[i + 1];
            b += d[i + 2];
            n++;
          }
          const hex = n ? `#${[r, gr, b].map((v) => Math.round(v / n).toString(16).padStart(2, "0")).join("")}` : FALLBACK_BODY;
          cache.set(url, hex);
          resolve(hex);
        } catch {
          resolve(FALLBACK_BODY);
        }
      };
      img.onerror = () => resolve(FALLBACK_BODY);
      img.src = url;
    });
    pending.set(url, job);
  }
  return job;
}

/** The body colour for a picture url (a neutral grey until measured, or without a picture). */
export function useBodyColor(url: string | null): string {
  const [color, setColor] = useState(url ? (cache.get(url) ?? FALLBACK_BODY) : FALLBACK_BODY);
  useEffect(() => {
    let alive = true;
    if (!url) setColor(FALLBACK_BODY);
    else void measure(url).then((c) => alive && setColor(c));
    return () => {
      alive = false;
    };
  }, [url]);
  return color;
}

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Mix `hex` toward black (amount < 0) or white (amount > 0). */
export function shade(hex: string, amount: number): string {
  const to = amount < 0 ? 0 : 255;
  const a = Math.abs(amount);
  return `#${channels(hex).map((v) => Math.round(v + (to - v) * a).toString(16).padStart(2, "0")).join("")}`;
}

/** Writing colour that reads on `hex`. */
export function inkOn(hex: string): string {
  const [r, g, b] = channels(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.58 ? "#17171a" : "#f4f4f6";
}
