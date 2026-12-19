// What the routing of a patch does, in words and as paths. Ported from geppo1988/hompero-studio (MIT), whose notes cover both Ampero II models.
import type { Routing, RoutingIo } from "./lib/stage.mjs";

export const IN_SOURCES = ["Input", "FX RTN", "USB 3/4", "USB 5/6", "USB 7/8", "Chain A", "None"];
export const OUT_TARGETS = ["All outputs", "FX SND", "Chain B", "None", "Unbalanced", "Balanced & Phones"];
const IN_CH = ["L", "R", "Sum", "Stereo"];

export const positionLabel = (p: number) => (p < 6 ? "A" : "B") + ((p % 6) + 1);
const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);

export const ioName = (io: RoutingIo) => (io.out ? OUT_TARGETS : IN_SOURCES)[io.source] ?? `Code ${io.source}`;
/** The short caption under an input or output */
export const ioCaption = (io: RoutingIo) => (io.out ? (["All", "FX SND", "Chain B", "None", "Unbal.", "Bal. + Ph."][io.source] ?? ioName(io)) : io.source <= 4 ? `${ioName(io)} ${IN_CH[io.a] ?? ""}`.trim() : ioName(io));

export interface RoutePath {
  in: RoutingIo;
  pos: number[];
  out: RoutingIo;
}

export interface RouteInfo {
  type: "Serial" | "Split-Mix" | "Y-A/B" | "A/B-Y" | "Parallel" | "Chain A only";
  paths: RoutePath[];
  usedB: boolean;
}

/** Type of the routing, and the signal paths from an input to an output (paths with no input are dropped) */
export function analyseRouting(r: Routing): RouteInfo {
  const { split: s, mix: m } = r;
  const B = range(6, 12);
  const [i0, i1] = r.in;
  const [o0, o1] = r.out;
  let type: RouteInfo["type"];
  let paths: RoutePath[];
  if (r.serial) {
    type = "Serial";
    paths = [{ in: i0, pos: range(0, 12), out: o1 }];
  } else if (s !== null && m !== null) {
    type = "Split-Mix";
    paths = [{ in: i0, pos: range(0, 6), out: o0 }, { in: i0, pos: [...range(0, s), ...B, ...range(m, 6)], out: o0 }];
  } else if (s !== null) {
    type = "Y-A/B";
    paths = [{ in: i0, pos: range(0, 6), out: o0 }, { in: i0, pos: [...range(0, s), ...B], out: o1 }];
  } else if (m !== null) {
    type = "A/B-Y";
    paths = [{ in: i0, pos: range(0, 6), out: o0 }, { in: i1, pos: [...B, ...range(m, 6)], out: o0 }];
  } else {
    type = "Parallel";
    paths = [{ in: i0, pos: range(0, 6), out: o0 }, { in: i1, pos: B, out: o1 }];
  }
  paths = paths.filter((p) => p.in.source !== 6);
  const usedB = paths.some((p) => p.pos.includes(6));
  if (type === "Parallel" && !usedB) type = "Chain A only";
  return { type, paths, usedB };
}

const where = (k: number | null) => (k === 6 ? "after A6" : `before ${positionLabel(k ?? 0)}`);
const src = (io: RoutingIo) => (io.source <= 4 ? `${ioName(io)} ${IN_CH[io.a] ?? ""}`.trim() : ioName(io));
const dst = (io: RoutingIo) => (io.source === 0 ? "all outputs" : ioName(io));

/** One sentence that says the routing in plain words */
export function describeRouting(r: Routing): string {
  const a = analyseRouting(r);
  const [i0, i1] = r.in;
  const [o0, o1] = r.out;
  switch (a.type) {
    case "Serial":
      return `${src(i0)} runs through all of chain A, then all of chain B, and goes to ${dst(o1)}.`;
    case "Split-Mix":
      return `${src(i0)} splits ${where(r.split)} into two paths. They run side by side, join again ${where(r.mix)} and go to ${dst(o0)}.`;
    case "Y-A/B":
      return `${src(i0)} splits ${where(r.split)}. Chain A goes to ${dst(o0)}, chain B goes to ${dst(o1)}.`;
    case "A/B-Y":
      return i1.source === 6 ? `Chain B would join chain A ${where(r.mix)}, but its input is None, so only chain A plays.` : `Chain A takes ${src(i0)}, chain B takes ${src(i1)}. B joins A ${where(r.mix)} and both go to ${dst(o0)}.`;
    case "Chain A only":
      return `${src(i0)} runs through chain A to ${dst(o0)}. Chain B has no input, so it is not used.`;
    default:
      return `Two separate chains: ${src(i0)} through A to ${dst(o0)}, ${src(i1)} through B to ${dst(o1)}.`;
  }
}
