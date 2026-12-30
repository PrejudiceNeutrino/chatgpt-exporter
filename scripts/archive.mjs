import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { zipSync, unzipSync } from "fflate";
import assert from "node:assert/strict";
const manifest = JSON.parse(readFileSync("dist/manifest.json", "utf8"));
assert.ok(
  !manifest.oauth2 && !manifest.key && !manifest.host_permissions,
  "Build without local OAuth settings before packaging.",
);
const files = {};
for (const entry of readdirSync("dist", {
  recursive: true,
  withFileTypes: true,
})) {
  if (!entry.isFile()) continue;
  const path = (entry.parentPath + "/" + entry.name)
    .replaceAll("\\", "/")
    .replace(/^dist\//, "");
  assert.match(
    path,
    /^(?:assets\/)?[\w.-]+\.(?:js|html|txt|css|woff2?|ttf|json|png)$/i,
  );
  files[path] = readFileSync("dist/" + path);
}
for (const path of [
  "manifest.json",
  "editor.html",
  "content.js",
  "worker.js",
  "THIRD_PARTY.txt",
  "LICENSE.txt",
  ...Object.values(manifest.icons),
])
  assert.ok(files[path]);
const bytes = zipSync(files);
const decoded = unzipSync(bytes);
for (const [name, content] of Object.entries(files))
  assert.ok(content.equals(decoded[name]));
mkdirSync("release", { recursive: true });
const path = "release/chatgpt-exporter-" + manifest.version + ".zip";
writeFileSync(path, bytes);
console.log("Verified", Object.keys(files).length, "files in", path);
