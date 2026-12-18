// folder picker and drag-and-drop

import { filesFromZip } from "./zip.js";

function isZip(file) {
  const name = file.name?.toLowerCase() ?? "";
  return name.endsWith(".zip") || file.type === "application/zip" || file.type === "application/x-zip-compressed";
}

async function toRecord(file, path) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  return { path, size: bytes.byteLength, text };
}

export async function filesFromFileList(list, mode) {
  const selected = [...list];
  if (mode === "zip") {
    const files = [];
    for (const file of selected) files.push(...filesFromZip(new Uint8Array(await file.arrayBuffer())));
    return files;
  }
  const files = [];
  for (const file of selected) {
    const relative = file.webkitRelativePath || file.name;
    const parts = relative.split("/").filter(Boolean);
    const path = parts.length > 1 ? parts.slice(1).join("/") : parts[0] || file.name;
    files.push(await toRecord(file, path));
  }
  return files;
}

function fileFromEntry(entry) {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

function readAllEntries(reader) {
  return new Promise((resolve, reject) => {
    const all = [];
    const read = () => {
      reader.readEntries((batch) => {
        if (!batch.length) {
          resolve(all);
          return;
        }
        all.push(...batch);
        read();
      }, reject);
    };
    read();
  });
}

async function collectEntry(entry, top) {
  if (entry.isFile) {
    const file = await fileFromEntry(entry);
    if (top && isZip(file)) return filesFromZip(new Uint8Array(await file.arrayBuffer()));
    return [await toRecord(file, entry.name)];
  }
  if (!entry.isDirectory) return [];
  const children = await readAllEntries(entry.createReader());
  const files = [];
  for (const child of children) {
    const nested = await collectEntry(child, false);
    if (top) files.push(...nested);
    else files.push(...nested.map((item) => ({ ...item, path: `${entry.name}/${item.path}` })));
  }
  return files;
}

export async function filesFromDataTransfer(dataTransfer) {
  const items = [...(dataTransfer.items ?? [])].filter((item) => item.kind === "file");
  if (items.length && items.some((item) => typeof item.webkitGetAsEntry === "function")) {
    const files = [];
    for (const item of items) {
      const entry = item.webkitGetAsEntry?.();
      if (entry) files.push(...(await collectEntry(entry, true)));
      else {
        const file = item.getAsFile();
        if (file) files.push(...(await filesFromBrowserFile(file)));
      }
    }
    return files;
  }
  const loose = [];
  for (const file of [...(dataTransfer.files ?? [])]) loose.push(...(await filesFromBrowserFile(file)));
  return loose;
}

async function filesFromBrowserFile(file) {
  if (isZip(file)) return filesFromZip(new Uint8Array(await file.arrayBuffer()));
  return [await toRecord(file, file.name)];
}
