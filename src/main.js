// Wires the page together.
import { promptText, skillText } from "./content/text.js";

import { checklist } from "./content/checklist.js";
import { scan } from "./engine/scan.js";
import { filesFromDataTransfer, filesFromFileList } from "./input/folder.js";
import { GithubError, githubCheckAllowed, loadGithubRepo } from "./input/github.js";
import { buildZip } from "./input/zip.js";
import { renderChecklist, renderReport } from "./report/render.js";
import { leakyApp } from "../tests/fixtures.js";

const promptBox = document.querySelector("#self-check");
const copyButton = document.querySelector("#copy-prompt");
const copyStatus = document.querySelector("#copy-status");
const tabs = [...document.querySelectorAll('[role="tab"]')];
const folderInput = document.querySelector("#folder-input");
const zipInput = document.querySelector("#zip-input");
const dropZone = document.querySelector("#drop-zone");
const filePanel = document.querySelector("#panel-files");
const scanStatus = document.querySelector("#scan-status");
const reportRoot = document.querySelector("#report");
const downloadSample = document.querySelector("#download-sample");
const downloadStatus = document.querySelector("#download-status");
const githubForm = document.querySelector("#github-form");
const githubUrl = document.querySelector("#github-url");
const githubOwn = document.querySelector("#github-own");
const githubCheck = document.querySelector("#github-check");
const githubStatus = document.querySelector("#github-status");
const skillBox = document.querySelector("#skill-text");
const downloadSkill = document.querySelector("#download-skill");
const skillStatus = document.querySelector("#skill-status");

const iOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
if (iOS) document.documentElement.classList.add("ios");

renderChecklist(document.querySelector("#checklist-title"), document.querySelector("#checklist"), checklist);

function selectTab(tab) {
  for (const item of tabs) {
    const selected = item === tab;
    item.setAttribute("aria-selected", selected ? "true" : "false");
    item.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(item.getAttribute("aria-controls"));
    if (panel) panel.hidden = !selected;
  }
}

for (const tab of tabs) {
  tab.addEventListener("click", () => selectTab(tab));
}

document.querySelector('[role="tablist"]')?.addEventListener("keydown", (event) => {
  const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
  if (!keys.includes(event.key)) return;
  event.preventDefault();
  const current = tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true");
  let next = current < 0 ? 0 : current;
  if (event.key === "ArrowRight") next = (current + 1) % tabs.length;
  if (event.key === "ArrowLeft") next = (current - 1 + tabs.length) % tabs.length;
  if (event.key === "Home") next = 0;
  if (event.key === "End") next = tabs.length - 1;
  tabs[next].focus();
  selectTab(tabs[next]);
});

copyButton?.addEventListener("click", async () => {
  const text = promptBox?.value ?? "";
  try {
    await navigator.clipboard.writeText(text);
    if (copyStatus) copyStatus.textContent = "Copied.";
  } catch {
    promptBox?.focus();
    promptBox?.select();
    if (copyStatus) copyStatus.textContent = "Select the prompt and copy it manually.";
  }
});

function paint() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });
}

async function checkFiles(files) {
  if (!scanStatus || !reportRoot) return;
  if (!files.length) {
    scanStatus.textContent = "No files found.";
    reportRoot.replaceChildren();
    return;
  }
  scanStatus.textContent = `Checking ${files.length} files…`;
  reportRoot.replaceChildren();
  await paint();
  const report = scan(files);
  scanStatus.textContent = "";
  renderReport(reportRoot, report);
}

folderInput?.addEventListener("change", async () => {
  const list = folderInput.files;
  if (!list?.length) return;
  try {
    await checkFiles(await filesFromFileList(list, "folder"));
  } catch {
    if (scanStatus) scanStatus.textContent = "Could not read that folder.";
  }
  folderInput.value = "";
});

zipInput?.addEventListener("change", async () => {
  const list = zipInput.files;
  if (!list?.length) return;
  try {
    await checkFiles(await filesFromFileList(list, "zip"));
  } catch {
    if (scanStatus) scanStatus.textContent = "Could not read that zip.";
  }
  zipInput.value = "";
});

filePanel?.addEventListener("dragenter", (event) => {
  event.preventDefault();
  dropZone?.classList.add("drop-active");
});

filePanel?.addEventListener("dragover", (event) => {
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  dropZone?.classList.add("drop-active");
});

filePanel?.addEventListener("dragleave", (event) => {
  if (!filePanel.contains(event.relatedTarget)) dropZone?.classList.remove("drop-active");
});

filePanel?.addEventListener("drop", async (event) => {
  event.preventDefault();
  dropZone?.classList.remove("drop-active");
  try {
    await checkFiles(await filesFromDataTransfer(event.dataTransfer));
  } catch {
    if (scanStatus) scanStatus.textContent = "Could not read that drop.";
  }
});

function inPreviewFrame() {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

githubOwn?.addEventListener("change", () => {
  if (githubCheck) githubCheck.disabled = !githubCheckAllowed(githubOwn.checked);
});

githubForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!githubCheckAllowed(githubOwn?.checked)) return;
  if (githubStatus) githubStatus.textContent = "";
  if (githubCheck) githubCheck.disabled = true;
  try {
    const loaded = await loadGithubRepo(githubUrl?.value ?? "", {
      onProgress({ done, total }) {
        if (scanStatus) scanStatus.textContent = `Downloading ${done} of ${total}…`;
      },
    });
    await checkFiles(loaded.files);
  } catch (err) {
    if (scanStatus) scanStatus.textContent = "";
    if (githubStatus) {
      githubStatus.textContent = err instanceof GithubError ? err.message : "Could not read that GitHub repo.";
    }
  } finally {
    if (githubCheck) githubCheck.disabled = !githubCheckAllowed(githubOwn?.checked);
  }
});

downloadSample?.addEventListener("click", () => {
  if (!downloadStatus) return;
  try {
    const { files } = leakyApp();
    const zipped = buildZip(files);
    if (!zipped?.byteLength) {
      downloadStatus.textContent = "Could not build the sample zip.";
      return;
    }
    saveBlob(new Blob([zipped], { type: "application/zip" }), "leaky-app.zip");
    downloadStatus.textContent = inPreviewFrame()
      ? "If the download did not start, open this page in a separate browser tab and try again."
      : "Download started: leaky-app.zip.";
  } catch {
    downloadStatus.textContent = "Could not build the sample zip.";
  }
});

downloadSkill?.addEventListener("click", () => {
  if (!skillStatus) return;
  const text = skillBox?.value ?? "";
  if (text.length < 100) {
    skillStatus.textContent = "Could not read the skill file.";
    return;
  }
  try {
    const zipped = buildZip([{ path: "preshare/SKILL.md", text }]);
    if (!zipped?.byteLength) {
      skillStatus.textContent = "Could not build the skill zip.";
      return;
    }
    saveBlob(new Blob([zipped], { type: "application/zip" }), "preshare-skill.zip");
    skillStatus.textContent = inPreviewFrame()
      ? "If the download did not start, open this page in a separate browser tab and try again."
      : "Download started: preshare-skill.zip.";
  } catch {
    skillStatus.textContent = "Could not build the skill zip.";
  }
});

if (promptBox) promptBox.value = promptText;
if (skillBox) skillBox.value = skillText;
