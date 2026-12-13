// Levels of the pedal's USB audio, read from the sound it sends to the computer. This asks the pedal nothing over MIDI.
import { host } from "@/host";
import { waveRate, type LevelsApi } from "@shared/host/levels";
/** The bottom of the meter, in dB below full scale */
export const FLOOR_DB = -60;

/** The peak of a block of samples, in dBFS, not below FLOOR_DB. */
export function peakDb(samples: ArrayLike<number>): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = Math.abs(samples[i]);
    if (v > peak) peak = v;
  }
  return peak <= 0 ? FLOOR_DB : Math.max(FLOOR_DB, 20 * Math.log10(peak));
}

/** Full scale, or as good as */
export const isClip = (db: number) => db >= -0.1;

/** 0 at the floor, 1 at full scale */
export const meterPosition = (db: number) => Math.max(0, Math.min(1, 1 - db / FLOOR_DB));

export interface PedalAudio {
  /** One reader per USB channel the system gives: the peak since the last call, in dBFS */
  channels: (() => number)[];
  /** The latest third of a second of the channel asked for with `wave`; only the native reader has it */
  wave?: () => { samples: Float32Array; rate: number };
  close(): void;
}

/** Every channel through the desktop app's native reader, when it has one; otherwise the browser's two channels. */
export async function openPedalAudio(wave?: number): Promise<PedalAudio> {
  const native = host.levels;
  if (native) {
    try {
      return await openNativeLevels(native, wave);
    } catch {
      /* the browser's two channels below */
    }
  }
  return openBrowserAudio();
}

async function openNativeLevels(api: LevelsApi, wave?: number): Promise<PedalAudio> {
  const input = await api.start("Ampero", wave);
  const sound = new Float32Array(4096);
  const offWave =
    wave === undefined
      ? null
      : api.onWave((samples) => {
          const n = Math.min(samples.length, sound.length);
          sound.copyWithin(0, n);
          sound.set(samples.slice(-n), sound.length - n);
        });
  // Each channel keeps the highest peak until the meter reads it
  const held = new Array<number>(input.channels).fill(0);
  const off = api.onLevels((peaks) => peaks.forEach((p, i) => i < held.length && (held[i] = Math.max(held[i], p))));
  return {
    channels: held.map((_, i) => () => {
      const p = held[i];
      held[i] = 0;
      return p <= 0 ? FLOOR_DB : Math.max(FLOOR_DB, 20 * Math.log10(p));
    }),
    wave: offWave ? () => ({ samples: sound, rate: waveRate(input.rate) }) : undefined,
    close() {
      off();
      offWave?.();
      void api.stop().catch(() => {});
    },
  };
}

async function openBrowserAudio(match = /ampero/i): Promise<PedalAudio> {
  const media = navigator.mediaDevices;
  if (!media?.getUserMedia) throw new Error("This computer gives the app no audio input.");
  // Device names are only listed once audio input has been allowed
  const first = await media.getUserMedia({ audio: true });
  first.getTracks().forEach((t) => t.stop());
  const device = (await media.enumerateDevices()).find((d) => d.kind === "audioinput" && match.test(d.label));
  if (!device) throw new Error("The pedal's USB audio was not found. Plug it in by USB.");
  const stream = await media.getUserMedia({ audio: { deviceId: { exact: device.deviceId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 8 } } });
  const context = new AudioContext();
  void context.resume();
  const source = context.createMediaStreamSource(stream);
  const count = Math.max(1, stream.getAudioTracks()[0]?.getSettings().channelCount ?? source.channelCount);
  const splitter = context.createChannelSplitter(count);
  source.connect(splitter);
  const channels = Array.from({ length: count }, (_, i) => {
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    splitter.connect(analyser, i);
    const buffer = new Float32Array(analyser.fftSize);
    return () => {
      analyser.getFloatTimeDomainData(buffer);
      return peakDb(buffer);
    };
  });
  return {
    channels,
    close() {
      stream.getTracks().forEach((t) => t.stop());
      void context.close();
    },
  };
}
