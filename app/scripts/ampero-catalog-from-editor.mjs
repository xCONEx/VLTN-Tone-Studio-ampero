#!/usr/bin/env node
// Builds the Ampero II model catalog and pedal pictures from Hotone's own editor, installed on this computer.
// Vendor data is never committed: both outputs are git-ignored and made here, from the user's installation.
//   node scripts/ampero-catalog-from-editor.mjs ["/Applications/Ampero II.app"]
// Writes src/renderer/src/ampero/data/catalog.generated.json and src/renderer/public/ampero-icons/<MODULE>/<Name>.png
// (pictures are shrunk with macOS `sips`; without it they are copied as they are).
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const app = process.argv[2] ?? "/Applications/Ampero II.app";
const assets = join(app, "Contents/Frameworks/App.framework/Versions/A/Resources/flutter_assets/assets");
const dataDir = join(assets, "data");
if (!existsSync(dataDir)) {
  console.error(`Hotone's editor was not found at ${app}. Install it, or pass its path.`);
  process.exit(1);
}
const versions = readdirSync(dataDir).filter((f) => /^v[\d.]+_alg_data\.json$/.test(f));
const key = (f) => f.match(/\d+/g).map(Number);
versions.sort((a, b) => key(b).reduce((r, n, i) => r || n - key(a)[i], 0));
const file = versions[0];
const catalog = JSON.parse(readFileSync(join(dataDir, file), "utf8")).PluginProperties.Modules.Catalog;

const dirOf = (module) => module.replace(/ /g, "_");
/** The editor's short "based on" line, without trademark signs and asterisks, so it can be searched ("Marshall", "Tweed"). */
const plain = (text) => String(text ?? "").replace(/[™®*]/g, "").replace(/\s+/g, " ").trim().slice(0, 160);
const outIcons = join(root, "src/renderer/public/ampero-icons");
const modules = catalog.map((c) => c.Name);
const byCode = {};
let icons = 0;
for (const c of catalog) {
  const dir = dirOf(c.Name);
  const srcDir = join(assets, "image/EffectIcons", dir);
  const present = existsSync(srcDir) ? new Set(readdirSync(srcDir)) : new Set();
  for (const a of c.Alg) {
    const png = `${a.Name.replace(/[^A-Za-z0-9+]+/g, "_")}.png`;
    let icon = null;
    if (present.has(png)) {
      icon = `${dir}/${png}`;
      mkdirSync(join(outIcons, dir), { recursive: true });
      const to = join(outIcons, dir, png);
      if (!existsSync(to)) {
        try {
          execFileSync("sips", ["-Z", "220", join(srcDir, png), "--out", to], { stdio: "ignore" });
        } catch {
          copyFileSync(join(srcDir, png), to);
        }
      }
      icons++;
    }
    byCode[a.Code] = {
      m: Number(c.Index),
      n: a.Name,
      c: a.classify ?? "",
      d: plain(a.desInforEN),
      i: icon,
      p: [].concat(a.Widget ?? []).map((w) => ({ n: w.Name, id: Number(w.ID), min: Number(w.DisplayMin), max: Number(w.DisplayMax), step: Number(w.Step), def: Number(w.DefaultValue), t: Number(w.Type) })),
    };
  }
}
mkdirSync(join(root, "src/renderer/src/ampero/data"), { recursive: true });
writeFileSync(join(root, "src/renderer/src/ampero/data/catalog.generated.json"), JSON.stringify({ source: file, modules, byCode }));
console.log(`${Object.keys(byCode).length} models from ${file}, ${icons} pictures.`);
