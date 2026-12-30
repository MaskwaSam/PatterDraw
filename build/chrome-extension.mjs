import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { zipSync } from "fflate";

export const CHROME_EXTENSION_ARCHIVE = "assets/patterdraw-chrome.zip";
const extensionRoot = new URL("../extension/", import.meta.url);

// MV3 blocks inline import maps. Resolve the pinned GeoGon map to the same
// local files in the ZIP only. Leave the verified web distribution intact.
function resolveGeoGonImports(files) {
  const root = "geogon/build/three-0.185.1/";
  const html = files["geogon/index.html"].toString();
  const map = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  const imports = map && JSON.parse(map[1]).imports;
  if (imports?.three !== "./build/three-0.185.1/three.module.js"
    || imports["three/addons/controls/"] !== "./build/three-0.185.1/controls/"
    || imports["three/addons/lines/"] !== "./build/three-0.185.1/lines/") {
    throw new Error("Review the changed GeoGon import map before Chrome packaging.");
  }
  files["geogon/index.html"] = Buffer.from(html.replace(map[0], "")
    .replace("script-src 'self' 'unsafe-inline'", "script-src 'self'"));
  for (const name of Object.keys(files)) {
    if (name !== "geogon/app.js" && !(name.startsWith(root) && name.endsWith(".js"))) continue;
    const source = files[name].toString();
    const local = source.replace(/^((?:import [^\n]+|}) from )'three(?:\/addons\/([^']+))?'/gm,
      (_, prefix, addon) => {
        const target = root + (addon || "three.module.js");
        if (!Object.hasOwn(files, target)) throw new Error("Missing packaged import: " + target);
        const relative = path.posix.relative(path.posix.dirname(name), target);
        return prefix + "'" + (relative.startsWith(".") ? "" : "./") + relative + "'";
      });
    if (local !== source) files[name] = Buffer.from(local);
  }
  files["geogon/PATTERDRAW_VENDOR.md"] = Buffer.from(
    files["geogon/PATTERDRAW_VENDOR.md"].toString()
    + "\n## Chrome extension adaptation\n\nPatterDraw replaces the inline import map with relative imports in the extension copy of index.html, app.js and the Three.js controls and lines modules. The upstream hashes above describe the original web files.\n",
  );
}

// Use the same finalized startup and lazy assets as the verified web worker.
// Neither the web worker, its duplicate offline pack, nor a prior ZIP belongs
// inside the extension. Avoid sweeping arbitrary files from the output folder.
export async function createChromeExtensionArchive(outputDirectory, runtimeEntries) {
  const files = Object.create(null);
  const manifest = JSON.parse(await readFile(new URL("manifest.json", extensionRoot), "utf8"));
  for (const name of ["manifest.json", "background.js", "mathjax-worker.js", ...Object.values(manifest.icons)]) {
    if (!/^(manifest\.json|background\.js|mathjax-worker\.js|icons\/\d+\.png)$/.test(name)) {
      throw new Error("Unexpected Chrome extension resource: " + name);
    }
    files[name] = await readFile(new URL(name, extensionRoot));
  }
  for (const entry of runtimeEntries) {
    const name = entry.path.slice(2);
    if (!entry.path.startsWith("./") || !/^[\w./-]+$/.test(name)
      || name.split("/").some((part) => !part || part === ".." || part === ".")
      || Object.hasOwn(files, name)) {
      throw new Error("Invalid extension runtime path: " + entry.path);
    }
    const data = await readFile(path.join(outputDirectory, name));
    if (createHash("sha256").update(data).digest("hex") !== entry.sha256) {
      throw new Error("Finalized runtime changed during Chrome packaging: " + name);
    }
    files[name] = name.endsWith(".woff2") ? [data, { level: 0 }] : data;
  }
  // Include notices which the service worker doesn't need at runtime.
  for (const folder of ["licenses", "geogon", "geogon/build/three-0.185.1", "pdfjs/standard_fonts"]) {
    for (const entry of await readdir(path.join(outputDirectory, folder), { withFileTypes: true })) {
      if (entry.isFile() && (/^LICENSE/.test(entry.name) || /\.(md|txt)$/.test(entry.name))) {
        const name = folder + "/" + entry.name;
        files[name] = await readFile(path.join(outputDirectory, name));
      }
    }
  }
  resolveGeoGonImports(files);
  // A fixed local ZIP timestamp and sorted input keep rebuilds reproducible.
  return zipSync(Object.fromEntries(Object.keys(files).sort().map((name) => [name, files[name]])), {
    level: 6,
    mtime: new Date(2000, 0, 1),
  });
}
