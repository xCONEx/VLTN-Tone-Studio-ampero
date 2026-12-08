#!/usr/bin/env node
// Builds the native level reader (native/levels-mac.c) for both Mac processors. Elsewhere it does nothing: the app falls back to the
// browser's two channels.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
if (process.platform === "darwin") {
  mkdirSync("native/bin", { recursive: true });
  execFileSync("clang", ["-O2", "-arch", "arm64", "-arch", "x86_64", "-mmacosx-version-min=11.0", "-framework", "CoreAudio", "-framework", "CoreFoundation", "-o", "native/bin/ampero-levels", "native/levels-mac.c"], { stdio: "inherit" });
  execFileSync("codesign", ["--force", "--sign", "-", "native/bin/ampero-levels"], { stdio: "inherit" });
  console.log("native/bin/ampero-levels built");
}
