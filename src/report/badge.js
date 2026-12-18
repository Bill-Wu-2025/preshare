// "Checked with Preshare" SVG badge

export const xPostLine = "Checked with Preshare before sharing.";
export const badgeBlocked = "Fix the red items to get a badge.";

export function offersBadge(report) {
  return report.filesChecked > 0 && !report.findings.some((item) => item.severity === "fix");
}

export function badgeDate(createdAt) {
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString().slice(0, 10);
}

export function badgeText(date) {
  return `Preshare | checked ${date}`;
}

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&")
    .replaceAll("<", "<")
    .replaceAll(">", ">");
}

export function badgeSvg(date) {
  const text = badgeText(date);
  const width = Math.max(280, text.length * 9 + 28);
  const label = escapeXml(text);
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="28" viewBox="0 0 ${width} 28" role="img">`,
    `<title>${label}</title>`,
    `<rect width="${width}" height="28" rx="4" fill="#14120e"/>`,
    `<text x="14" y="19" fill="#fffdf8" font-family="system-ui, sans-serif" font-size="14">${label}</text>`,
    `</svg>`,
    "",
  ].join("\n");
}

export function badgeMarkdown(date) {
  return `![${badgeText(date)}](./preshare-badge.svg)`;
}
