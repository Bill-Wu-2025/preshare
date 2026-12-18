// results UI

import { badgeBlocked, badgeDate, badgeMarkdown, badgeSvg, offersBadge, xPostLine } from "./badge.js";
import { buildFixMessage, thingsOnlyYouCanDo } from "./fixprompt.js";
import { buildReportMarkdown } from "./markdown.js";

const GROUPS = [
  { severity: "fix", title: "Fix before sharing", className: "group-fix" },
  { severity: "check", title: "Check by hand", className: "group-check" },
  { severity: "info", title: "FYI", className: "group-info" },
];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function summaryLine(report) {
  const fix = report.findings.filter((item) => item.severity === "fix").length;
  const check = report.findings.filter((item) => item.severity === "check").length;
  const info = report.findings.filter((item) => item.severity === "info").length;
  const files = report.filesChecked;
  const fileWord = files === 1 ? "file" : "files";
  return `${fix} to fix before sharing, ${check} to check by hand, ${info} FYI. Checked ${files} ${fileWord}. Your report stays in this browser.`;
}

async function copyText(text, status) {
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = "Copied.";
  } catch {
    status.textContent = "Select the prompt and copy it manually.";
  }
}

function downloadFile(filename, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function renderFinding(finding) {
  const card = el("article", "finding");
  card.append(el("h3", "", finding.title));
  const where = el("p", "where");
  where.append(el("span", "path", `${finding.path}:${finding.line}`));
  where.append(el("span", "location", finding.location));
  card.append(where);
  card.append(el("p", "preview", finding.preview));
  card.append(el("p", "", finding.why));
  const actions = el("div", "actions");
  const button = el("button", "copy", "Copy fix prompt");
  button.type = "button";
  const status = el("p", "status");
  status.setAttribute("role", "status");
  button.addEventListener("click", () => {
    copyText(finding.fixPrompt, status);
  });
  actions.append(button, status);
  card.append(actions);
  if (finding.yourStep) {
    const step = el("p", "your-step");
    step.append(el("strong", "", "Your step: "));
    step.append(document.createTextNode(finding.yourStep));
    card.append(step);
  }
  return card;
}

function renderGroup(group, findings) {
  const section = el("section", `group ${group.className}`);
  const heading = el("h2");
  heading.append(document.createTextNode(`${group.title} `));
  heading.append(el("span", "count", String(findings.length)));
  section.append(heading);
  if (findings.length === 0) {
    section.append(el("p", "", "None."));
    return section;
  }
  for (const finding of findings) section.append(renderFinding(finding));
  return section;
}

function renderTools(report) {
  const wrap = el("div", "report-tools");
  const fixes = report.findings.filter((item) => item.severity === "fix");
  if (fixes.length > 0) {
    const message = buildFixMessage(report.findings);
    const actions = el("div", "actions");
    const button = el("button", "copy", "Copy all fixes for Grok Build");
    button.type = "button";
    button.id = "copy-all-fixes";
    const status = el("p", "status");
    status.setAttribute("role", "status");
    const preview = document.createElement("textarea");
    preview.id = "all-fixes-text";
    preview.readOnly = true;
    preview.spellcheck = false;
    preview.value = message;
    preview.hidden = true;
    button.addEventListener("click", () => {
      preview.hidden = false;
      copyText(message, status);
    });
    actions.append(button, status);
    wrap.append(actions, preview);
    const steps = thingsOnlyYouCanDo(report.findings);
    if (steps.length > 0) {
      const yours = el("section", "your-steps");
      yours.append(el("h2", "", "Things only you can do"));
      const list = el("ul");
      for (const step of steps) list.append(el("li", "", step));
      yours.append(list);
      wrap.append(yours);
    }
  }
  const download = el("button", "copy", "Download report (.md)");
  download.type = "button";
  download.id = "download-report";
  download.addEventListener("click", () => {
    downloadFile("preshare-report.md", buildReportMarkdown(report), "text/markdown");
  });
  wrap.append(download);
  return wrap;
}

function renderBadge(report) {
  const section = el("section", "badge-block");
  if (!offersBadge(report)) {
    section.append(el("p", "badge-note", report.filesChecked ? badgeBlocked : "No files checked. No badge issued."));
    return section;
  }
  const date = badgeDate(report.createdAt);
  const parsed = new DOMParser().parseFromString(badgeSvg(date), "image/svg+xml");
  const svg = parsed.documentElement;
  if (svg?.tagName?.toLowerCase() === "svg") {
    svg.classList.add("badge-svg");
    section.append(svg);
  }
  const download = el("button", "copy", "Download badge (.svg)");
  download.type = "button";
  download.addEventListener("click", () => {
    downloadFile("preshare-badge.svg", badgeSvg(date), "image/svg+xml");
  });
  section.append(download);
  section.append(el("p", "", "README snippet"));
  section.append(el("pre", "snippet", badgeMarkdown(date)));
  section.append(el("p", "x-post", xPostLine));
  return section;
}

export function renderReport(root, report) {
  root.replaceChildren();
  const summary = el("p", "scan-summary", summaryLine(report));
  summary.id = "scan-summary";
  summary.setAttribute("role", "status");
  const source = el("p", "scan-source", report.source);
  const time = el("time", "", report.createdAt);
  time.dateTime = report.createdAt;
  source.append(document.createTextNode(" · "), time);
  root.append(source, summary);
  root.append(renderTools(report));
  root.append(renderBadge(report));
  for (const group of GROUPS) {
    root.append(renderGroup(group, report.findings.filter((item) => item.severity === group.severity)));
  }
  const skipped = el("details", "skipped");
  const count = report.filesSkipped.length;
  skipped.append(el("summary", "", `Skipped files (${count})`));
  if (count === 0) {
    skipped.append(el("p", "", "No files were skipped."));
  } else {
    const list = el("ul");
    for (const file of report.filesSkipped) {
      list.append(el("li", "", `${file.path} — ${file.reason}`));
    }
    skipped.append(list);
  }
  root.append(skipped);
}

export function renderChecklist(titleNode, list, items) {
  const title = items.find((item) => !/^\d+\./.test(item)) ?? "Before you share the link";
  if (titleNode) titleNode.textContent = title;
  list.replaceChildren();
  items.forEach((text, index) => {
    if (!/^\d+\./.test(text)) return;
    const item = el("li");
    const label = el("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.id = `check-${index}`;
    const span = el("span", "", text);
    label.append(box, span);
    item.append(label);
    list.append(item);
  });
}
