import { execFileSync } from "node:child_process";
import { readFileSync, copyFileSync, lstatSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { siteFiles } from "./site-files.mjs";
import "./test.mjs";

if (process.exitCode) process.exit(process.exitCode);
const root = fileURLToPath(new URL("../", import.meta.url));
const out = join(root, "dist");
const allowed = new Set(siteFiles);
mkdirSync(out, { recursive: true });
function inspect(dir) {
  if (lstatSync(dir).isSymbolicLink()) throw new Error("Unexpected link in output: " + dir);
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, item.name);
    if (item.isDirectory()) inspect(path);
    else if (!item.isFile() || !allowed.has(relative(out, path).replaceAll("\\", "/"))) {
      throw new Error("Unexpected file in dist. Use a clean build directory: " + path);
    }
  }
}
inspect(out);
for (const name of siteFiles) {
  const file = join(out, name);
  mkdirSync(dirname(file), { recursive: true });
  copyFileSync(join(root, name), file);
}
for (const name of siteFiles) {
  if (!readFileSync(join(out, name)).equals(readFileSync(join(root, name)))) {
    throw new Error("Build mismatch: " + name);
  }
}
execFileSync(process.execPath, [join(root, "scripts/test-interface.mjs"), "--built"], { stdio: "inherit" });
console.log("Built", siteFiles.length, "static files in dist/");
