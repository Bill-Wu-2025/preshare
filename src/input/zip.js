// zip files (fflate)

import { strFromU8, strToU8, unzipSync, zipSync } from "../../vendor/fflate.min.js";

function normalize(path) {
  const parts = String(path)
    .replaceAll("\\", "/")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..");
  return parts.join("/");
}

function stripSingleRoot(files) {
  if (files.length === 0) return files;
  const first = files.map((file) => file.path.split("/")[0]);
  if (!files.every((file) => file.path.includes("/"))) return files;
  if (new Set(first).size !== 1) return files;
  return files.map((file) => ({ ...file, path: file.path.slice(first[0].length + 1) }));
}

export function filesFromZip(bytes) {
  const entries = unzipSync(bytes);
  const files = [];
  for (const [rawPath, data] of Object.entries(entries)) {
    if (!data || rawPath.endsWith("/")) continue;
    const path = normalize(rawPath);
    if (!path) continue;
    files.push({
      path,
      size: data.byteLength,
      text: strFromU8(data),
    });
  }
  return stripSingleRoot(files);
}

export function buildZip(files) {
  const entries = {};
  for (const file of files) {
    if (!file?.path) continue;
    entries[normalize(file.path)] = strToU8(file.text ?? "");
  }
  return zipSync(entries, { level: 0 });
}
