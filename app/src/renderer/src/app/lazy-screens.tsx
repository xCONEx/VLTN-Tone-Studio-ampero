// Screens loaded on demand. After the window is up they are all fetched while it is idle, so changing screens stays instant. A screen that
// has arrived is rendered directly, without a Suspense pass.
import { lazy, type ComponentType } from "react";

const loaders: (() => Promise<unknown>)[] = [];

export function lazyScreen(load: () => Promise<ComponentType>): ComponentType {
  let ready: ComponentType | null = null;
  let loading: Promise<{ default: ComponentType }> | null = null;
  const fetch = () =>
    (loading ??= load().then(
      (c) => ({ default: (ready = c) }),
      (e: unknown) => {
        loading = null;
        throw e;
      },
    ));
  const Deferred = lazy(fetch);
  loaders.push(fetch);
  return function Screen() {
    const Ready = ready;
    return Ready ? <Ready /> : <Deferred />;
  };
}

/** Fetch every screen once the window has had its first idle moment. Returns the cancel function. */
export function preloadScreens(): () => void {
  const timer = setTimeout(() => {
    for (const load of loaders) void load().catch(() => {});
  }, 300);
  return () => clearTimeout(timer);
}
