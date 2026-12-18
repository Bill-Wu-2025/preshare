// downloadable report (masked)

const GROUPS = [
  ["fix", "Fix before sharing"],
  ["check", "Check by hand"],
  ["info", "FYI"],
];

export function buildReportMarkdown(report) {
  const files = report.filesChecked;
  const lines = [
    "# Preshare report",
    "",
    ...(report.source ? ["Source: " + report.source.replace(/[\r\n]/g, " ").replace(/[\\`*_{}\[\]()<>!|]/g, "\\$&")] : []),
    `Date: ${report.createdAt}`,
    `Checked ${files} ${files === 1 ? "file" : "files"}.`,
    "",
  ];
  for (const [severity, title] of GROUPS) {
    const items = report.findings.filter((item) => item.severity === severity);
    lines.push(`## ${title}`, "");
    if (items.length === 0) {
      lines.push("None.", "");
      continue;
    }
    for (const finding of items) {
      lines.push(`### ${finding.title}`, "");
      lines.push(`- ${finding.path}:${finding.line}`);
      lines.push(`- ${finding.location}`);
      lines.push(`- ${finding.preview}`);
      lines.push("");
      lines.push(finding.why);
      lines.push("");
    }
  }
  lines.push("## Checklist", "");
  for (const item of report.checklist ?? []) {
    lines.push(/^\d+\./.test(item) ? `- [ ] ${item}` : item);
  }
  lines.push("", "## Skipped files", "");
  if (!report.filesSkipped.length) lines.push("No files were skipped.");
  else {
    for (const file of report.filesSkipped) lines.push(`- ${file.path} — ${file.reason}`);
  }
  lines.push("");
  return lines.join("\n");
}
