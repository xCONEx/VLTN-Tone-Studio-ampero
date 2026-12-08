#!/usr/bin/env node
// Builds the native level readers: native/levels-mac.c for both Mac processors (on a Mac), and native/levels-win.cpp for Windows with Zig
// (`zig` on the PATH, or ZIG=/path/to/zig), from any system. Without a compiler a reader is skipped and the app falls back to the browser's
// two channels on that system.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";

mkdirSync("native/bin", { recursive: true });
if (process.platform === "darwin") {
  execFileSync("clang", ["-O2", "-arch", "arm64", "-arch", "x86_64", "-mmacosx-version-min=11.0", "-framework", "CoreAudio", "-framework", "CoreFoundation", "-o", "native/bin/ampero-levels", "native/levels-mac.c"], { stdio: "inherit" });
  execFileSync("codesign", ["--force", "--sign", "-", "native/bin/ampero-levels"], { stdio: "inherit" });
  console.log("native/bin/ampero-levels built");
}
const zig = process.env.ZIG || "zig";
try {
  execFileSync(zig, ["c++", "-target", "x86_64-windows-gnu", "-O2", "-o", "native/bin/ampero-levels.exe", "native/levels-win.cpp", "-lole32", "-luuid"], { stdio: "inherit" });
  console.log("native/bin/ampero-levels.exe built");
} catch {
  console.log("Windows level reader skipped: no Zig (set ZIG=/path/to/zig)");
}
