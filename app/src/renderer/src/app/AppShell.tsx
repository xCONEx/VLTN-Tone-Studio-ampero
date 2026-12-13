import { Suspense, useEffect, type ComponentType } from "react";
import { lazyScreen, preloadScreens } from "./lazy-screens";
import { isElectron } from "@/host";
import { isDeviceKey } from "@shared/devices";
import { useDevice } from "@/state/device";
import { DEFAULT_DEVICE } from "@/state/device-model";
import { useNav, type Screen } from "@/state/nav";
import { TitleBar } from "./TitleBar";
import { Rail } from "./Rail";
import { StatusBar } from "./StatusBar";
import { useAppCommands } from "./commands";
import { useDeviceWatch } from "./device-watch";
import { useUpdateWatch } from "./updates";
import { CommandPalette } from "./palette/CommandPalette";
import { AboutDialog } from "./overlays/AboutDialog";
import { WhatsNewDialog } from "./overlays/WhatsNewDialog";
import { useWhatsNewOnLaunch } from "./whats-new";
import { UpdateDialog } from "./overlays/UpdateDialog";
import { UnsavedSwitchDialog } from "./overlays/UnsavedSwitchDialog";
import { FileDropOverlay } from "./overlays/FileDropOverlay";
import { RigScreen } from "@/screens/rig/RigScreen";
import { AmperoRig } from "@/screens/ampero/AmperoRig";
import { AmperoStage } from "@/screens/ampero/AmperoStage";
import { useRemoteBridge } from "@/screens/ampero/remote";
import { UnsavedDialog } from "@/screens/ampero/UnsavedDialog";
import { setAmperoSource, useAmpero } from "@/state/ampero";
import { usePedalMode, VALETON_ENABLED } from "@/state/pedal-mode";
import { StageMode } from "@/screens/setlist/StageMode";

// Everything but the two Rigs is loaded when first shown, so the window opens without parsing every screen.
const LibraryScreen = lazyScreen(() => import("@/screens/library/LibraryScreen").then((m) => m.LibraryScreen));
const TonesScreen = lazyScreen(() => import("@/screens/tones/TonesScreen").then((m) => m.TonesScreen));
const DeviceScreen = lazyScreen(() => import("@/screens/device/DeviceScreen").then((m) => m.DeviceScreen));
const CaptureEditorScreen = lazyScreen(() => import("@/screens/capture/CaptureEditorScreen").then((m) => m.CaptureEditorScreen));
const SongScreen = lazyScreen(() => import("@/screens/song/SongScreen").then((m) => m.SongScreen));
const SetlistScreen = lazyScreen(() => import("@/screens/setlist/SetlistScreen").then((m) => m.SetlistScreen));
const AmperoLibrary = lazyScreen(() => import("@/screens/ampero/AmperoLibrary").then((m) => m.AmperoLibrary));
const AmperoDevice = lazyScreen(() => import("@/screens/ampero/AmperoDevice").then((m) => m.AmperoDevice));
const AmperoSetlist = lazyScreen(() => import("@/screens/ampero/AmperoSetlist").then((m) => m.AmperoSetlist));

/** The screen for the pedal family in use: the Hotone Ampero ones, or the original Valeton ones. Nothing of the Valeton app is removed. */
const byMode = (ampero: ComponentType, valeton: ComponentType): ComponentType =>
  function ModeScreen() {
    const Screen = usePedalMode((m) => m.mode) === "ampero" ? ampero : valeton;
    return <Screen />;
  };

/** Device shows Settings (the app's own page) in both modes; its other page is per family. */
function DeviceByMode() {
  const mode = usePedalMode((m) => m.mode);
  const param = useNav((n) => n.param);
  return mode === "ampero" && param !== "settings" ? <AmperoDevice /> : <DeviceScreen />;
}

const SCREENS: Record<Screen, ComponentType> = {
  rig: byMode(AmperoRig, RigScreen),
  library: byMode(AmperoLibrary, LibraryScreen),
  tones: TonesScreen,
  device: DeviceByMode,
  capture: CaptureEditorScreen,
  song: SongScreen,
  setlist: byMode(AmperoSetlist, SetlistScreen),
};

/** Window frame: 52px title bar, floating glass rail, the active screen, 30px status bar, app-wide overlays. */
export function AppShell() {
  const screen = useNav((s) => s.screen);
  const lite = usePedalMode((m) => m.mode) === "ampero";
  useEffect(() => {
    document.documentElement.classList.toggle("lite", lite);
  }, [lite]);
  useLaunchParams();
  useRemoteBridge();
  useAppCommands();
  useDeviceWatch();
  useUpdateWatch();
  useWhatsNewOnLaunch();
  useEffect(preloadScreens, []);
  const Active = SCREENS[screen];
  return (
    <div className="grid h-full grid-cols-[84px_minmax(0,1fr)] grid-rows-[52px_minmax(0,1fr)]">
      <TitleBar className="col-span-2" />
      <Rail />
      <main className="flex min-h-0 min-w-0 flex-col">
        <div className="min-h-0 flex-1">
          <Suspense fallback={null}>
            <Active />
          </Suspense>
        </div>
        <StatusBar />
      </main>
      <CommandPalette />
      <StageMode />
      <AmperoStage />
      <UnsavedSwitchDialog />
      <UnsavedDialog />
      <AboutDialog />
      <WhatsNewDialog />
      <UpdateDialog />
      <FileDropOverlay />
    </div>
  );
}

/**
 * Launch parameters (demo builds, screenshots, E2E): `?mock=<device key>` connects that simulated model (`gp5`, `gp50`,
 * `gp200`, `gp200lt`, `gp200jr`), a bare `?mock` the simulated GP-5 with the bundled 100-slot backup;
 * `?screen=library` (and `&param=`) opens a screen. The desktop app connects to the
 * real pedal on launch; failures stay in the device store's error state (chip and Device screen show it).
 */
function useLaunchParams() {
  // An Ampero that shows up later (plugged in after launch, switched on) takes the screens over, unless a Valeton pedal is connected.
  useEffect(
    () =>
      useAmpero.subscribe((s, prev) => {
        if (s.status === "ready" && prev.status !== "ready" && useDevice.getState().status !== "connected") usePedalMode.getState().setMode("ampero");
      }),
    [],
  );
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const screen = q.get("screen");
    if (screen === "rig" || screen === "library" || screen === "tones" || screen === "device" || screen === "capture" || screen === "song" || screen === "setlist") useNav.getState().go(screen, q.get("param"));
    const mock = q.get("mock");
    if (mock === "ampero") {
      usePedalMode.getState().setMode("ampero");
      void import("@/ampero/simulate").then(({ simulatedAmpero }) => {
        setAmperoSource(simulatedAmpero());
        return useAmpero.getState().connect();
      });
    } else if (mock !== null && VALETON_ENABLED) {
      usePedalMode.getState().setMode("valeton");
      void useDevice.getState().connect("mock", { mockDevice: isDeviceKey(mock) ? mock : DEFAULT_DEVICE }).catch(() => {});
    } else if (isElectron) {
      // Look for the Hotone Ampero first. When none is plugged in, connect the Valeton pedal like before and show that family.
      void useAmpero.getState().autoConnect().then((found) => {
        if (found || !VALETON_ENABLED) return usePedalMode.getState().setMode("ampero");
        return useDevice.getState().connect("webmidi").then(() => {
          usePedalMode.getState().setMode("valeton");
          useAmpero.getState().stopAuto();
        }).catch(() => {});
      });
    }
  }, []);
}
